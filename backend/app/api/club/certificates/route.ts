/**
 * app/api/club/certificates/route.ts
 *
 * Certificates for one event. Owning club or admin only.
 *   GET    ?eventId=  → { available, event, certificates, candidates }
 *   POST   { eventId, template, source: "attended" | "registered",
 *            winners: boolean }
 *            → adds draft certificates for everyone eligible who doesn't
 *              have one yet (participation from the source list, winner
 *              certificates from the results list)
 *   PATCH  { eventId, action: "publish" | "unpublish" | "template",
 *            ids?: string[], template? }
 *   DELETE ?eventId=&id=  → removes one draft
 *
 * Only ended events can have certificates.
 */

import { z } from "zod";
import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { readAll } from "@/lib/supabase/read-all";
import { requireEventManager } from "@/lib/auth/require-event-manager";
import { COLLEGE_EMAIL_DOMAIN, rollFromEmail } from "@/lib/college/roll";
import { notifyEmails } from "@/lib/notifications";
import { hasEnded } from "@/lib/events/lifecycle";
import { eventIdSchema } from "@/lib/api/schemas";
import { CERT_COLUMNS, personKey, type Certificate } from "@/lib/certificates";
import {
  badRequest,
  created,
  notFound,
  ok,
  serverError,
  validationError,
} from "@/lib/api/response";

type Person = {
  name: string;
  email: string | null;
  roll_no: string | null;
  position?: string | null;
};

async function loadEvent(id: string) {
  const { data } = await supabaseAdmin
    .from("events")
    .select("id, name, club_id, start_datetime, end_datetime, clubs(name)")
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;
  const { clubs, ...rest } = data as typeof data & {
    clubs: { name: string } | { name: string }[] | null;
  };
  const club = Array.isArray(clubs) ? clubs[0] : clubs;
  return { ...rest, club_name: club?.name ?? null };
}

/** People who can get a certificate, from the event's own records. */
async function candidates(eventId: string) {
  const [att, regs, win] = await Promise.all([
    readAll((from, to) =>
      supabaseAdmin
        .from("event_attendance")
        .select("name, email, roll_no")
        .eq("event_id", eventId)
        .order("id")
        .range(from, to)
    ),
    readAll((from, to) =>
      supabaseAdmin
        .from("event_participants")
        .select("name, email, roll_no")
        .eq("event_id", eventId)
        .eq("registration_status", "approved")
        .neq("pass_type", "waitlist")
        .order("id")
        .range(from, to)
    ),
    supabaseAdmin
      .from("event_winners")
      .select("name, roll_no, position, team_name")
      .eq("event_id", eventId)
      .order("position"),
  ]);
  if (att.error || regs.error || win.error) throw new Error("lookup failed");

  const fill = (p: Person): Person => ({
    ...p,
    roll_no: p.roll_no || rollFromEmail(p.email),
  });
  const attended = (att.data ?? []).map(fill);
  const registered = (regs.data ?? []).map(fill);
  // Winners have no email: take it from their registration, by roll.
  const byRoll = new Map(
    [...registered, ...attended]
      .filter((p) => p.roll_no && p.email)
      .map((p) => [p.roll_no!.toLowerCase(), p.email])
  );
  const winners = (win.data ?? []).map((w) => ({
    name: w.name,
    roll_no: w.roll_no,
    email: w.roll_no ? (byRoll.get(w.roll_no.toLowerCase()) ?? null) : null,
    position: String(w.position),
  }));
  return { attended, registered, winners };
}

async function list(eventId: string) {
  return readAll((from, to) =>
    supabaseAdmin
      .from("event_certificates")
      .select(CERT_COLUMNS)
      .eq("event_id", eventId)
      .order("kind", { ascending: false })
      .order("participant_name")
      .order("id")
      .range(from, to)
  );
}

const serial = () =>
  `EMS-${new Date().getFullYear()}-${crypto.randomUUID().replace(/-/g, "").slice(0, 10).toUpperCase()}`;

export async function GET(req: Request) {
  const eventId = new URL(req.url).searchParams.get("eventId") ?? "";
  const guard = await requireEventManager(eventId);
  if (guard.error) return guard.error;

  const event = await loadEvent(eventId);
  if (!event) return notFound("Event not found");

  const certs = await list(eventId);
  if (certs.error) {
    // Table not created yet.
    logger.warn("[certificates] list", certs.error.message);
    return ok({ available: false, event, certificates: [], candidates: null });
  }
  try {
    const c = await candidates(eventId);
    return ok({
      available: true,
      event,
      ended: hasEnded(event),
      certificates: certs.data as Certificate[],
      candidates: {
        attended: c.attended.length,
        registered: c.registered.length,
        winners: c.winners.length,
      },
    });
  } catch {
    return serverError("Could not load participants");
  }
}

const postSchema = z.strictObject({
  eventId: eventIdSchema,
  template: z.enum(["classic", "modern", "minimal"]),
  source: z.enum(["attended", "registered", "none"]),
  winners: z.boolean(),
});

export async function POST(req: Request) {
  const parsed = postSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return validationError(parsed.error.issues);
  const { eventId, template, source, winners } = parsed.data;
  const guard = await requireEventManager(eventId);
  if (guard.error) return guard.error;

  const event = await loadEvent(eventId);
  if (!event) return notFound("Event not found");
  if (!hasEnded(event))
    return badRequest("Certificates open once the event has ended.");

  let people: Awaited<ReturnType<typeof candidates>>;
  try {
    people = await candidates(eventId);
  } catch {
    return serverError("Could not load participants");
  }

  const existing = await list(eventId);
  if (existing.error) return serverError("Certificates aren't set up yet");
  const have = new Set(
    (existing.data as Certificate[]).map(
      (c) => `${c.kind}:${personKey(c.roll_no, c.participant_name)}`
    )
  );

  const rows: Record<string, unknown>[] = [];
  const add = (p: Person, kind: "participation" | "winner") => {
    const key = `${kind}:${personKey(p.roll_no, p.name)}`;
    if (!p.name?.trim() || have.has(key)) return;
    have.add(key);
    rows.push({
      event_id: eventId,
      club_id: event.club_id,
      participant_name: p.name.trim(),
      participant_email: p.email?.toLowerCase() ?? null,
      roll_no: p.roll_no,
      kind,
      position: kind === "winner" ? (p.position ?? null) : null,
      template,
      serial: serial(),
      status: "draft",
    });
  };
  if (source !== "none")
    for (const p of people[source]) add(p, "participation");
  if (winners) for (const p of people.winners) add(p, "winner");

  if (rows.length) {
    const { error } = await supabaseAdmin
      .from("event_certificates")
      .insert(rows);
    if (error) {
      logger.error("[certificates] insert", error.message);
      return serverError("Could not create certificates");
    }
  }
  const after = await list(eventId);
  return created({ added: rows.length, certificates: after.data ?? [] });
}

const patchSchema = z.strictObject({
  eventId: eventIdSchema,
  action: z.enum(["publish", "unpublish", "template"]),
  ids: z.array(eventIdSchema).max(2000).optional(),
  template: z.enum(["classic", "modern", "minimal"]).optional(),
});

export async function PATCH(req: Request) {
  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return validationError(parsed.error.issues);
  const { eventId, action, ids, template } = parsed.data;
  const guard = await requireEventManager(eventId);
  if (guard.error) return guard.error;

  let values: Record<string, unknown>;
  if (action === "publish")
    values = { status: "published", issued_at: new Date().toISOString() };
  else if (action === "unpublish")
    values = { status: "draft", issued_at: null };
  else {
    if (!template) return badRequest("Pick a template");
    values = { template };
  }

  let q = supabaseAdmin
    .from("event_certificates")
    .update(values)
    .eq("event_id", eventId);
  if (ids?.length) q = q.in("id", ids);
  if (action === "publish") q = q.eq("status", "draft");
  const { data: changed, error } = await q.select(
    "id, participant_email, roll_no"
  );
  if (error) {
    logger.error("[certificates] update", error.message);
    return serverError("Could not update certificates");
  }
  if (action === "publish" && changed?.length) {
    const ev = await loadEvent(eventId);
    await notifyEmails(
      changed.map(
        (c) =>
          c.participant_email ??
          (c.roll_no ? `${c.roll_no}@${COLLEGE_EMAIL_DOMAIN}` : null)
      ),
      {
        kind: "certificate",
        title: `Certificate ready: ${ev?.name ?? "your event"}`,
        body: "Open your certificates to view or download it.",
        href: "/certificates",
        event_id: eventId,
        // Publishing one person's certificate later still tells them; a
        // student with two certificates for one event is told once.
        dedupe_key: `certificate:${eventId}`,
      }
    );
  }
  const after = await list(eventId);
  return ok({ certificates: after.data ?? [] });
}

export async function DELETE(req: Request) {
  const url = new URL(req.url);
  const eventId = url.searchParams.get("eventId") ?? "";
  const id = url.searchParams.get("id") ?? "";
  const guard = await requireEventManager(eventId);
  if (guard.error) return guard.error;
  if (!eventIdSchema.safeParse(id).success) return badRequest("Invalid id");

  // Published certificates are unpublished first, never deleted directly.
  const { data, error } = await supabaseAdmin
    .from("event_certificates")
    .delete()
    .eq("id", id)
    .eq("event_id", eventId)
    .eq("status", "draft")
    .select("id")
    .maybeSingle();
  if (error) return serverError("Could not remove certificate");
  if (!data) return notFound("Draft not found");
  return ok({ id });
}
