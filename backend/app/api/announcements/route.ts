/**
 * app/api/announcements/route.ts
 *
 * GET   → announcements for the signed-in user:
 *           students  college-wide (all / students) + notices from clubs
 *                     for events they registered for, and from clubs they
 *                     joined or follow
 *           clubs     college-wide (all / clubs) + their own notices
 *           faculty   college-wide (all / faculty)
 *           admin     everything college-wide
 *         College-wide notices also respect publish_at / expires_at and
 *         targets (selected clubs, students of selected departments).
 *         Each item carries read: true once the user opened it.
 * POST  → a club posts a notice to students registered for one of its
 *         events (or all its events when event_id is left out).
 * PATCH → a club hides or edits its own notice ({ id, ... }).
 */

import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getActor } from "@/lib/auth/actor";
import {
  announcementSchema,
  updateAnnouncementSchema,
} from "@/lib/api/schemas";
import { audit } from "@/lib/audit/log";
import {
  ANNOUNCEMENT_COLUMNS,
  isForReader,
  toAnnouncements,
  type Announcement,
  type Reader,
} from "@/lib/announcements";
import { parseRoll, rollFromEmail } from "@/lib/college/roll";
import {
  badRequest,
  created,
  forbidden,
  notFound,
  ok,
  serverError,
  unauthorized,
  validationError,
} from "@/lib/api/response";

export async function GET() {
  const actor = await getActor();
  if (!actor) return unauthorized("Not authenticated");

  const college = supabaseAdmin
    .from("announcements")
    .select(ANNOUNCEMENT_COLUMNS)
    .is("club_id", null)
    .eq("is_active", true)
    .order("created_at", { ascending: false })
    .limit(200);

  // A student's departments, from the branch code in their roll number.
  let departments: string[] = [];
  if (actor.role === "student") {
    const roll = rollFromEmail(actor.email);
    const code = roll ? parseRoll(roll)?.branchCode : null;
    if (code) {
      const { data } = await supabaseAdmin
        .from("departments")
        .select("id, branch_codes")
        .contains("branch_codes", [code]);
      departments = (data ?? []).map((d) => d.id as string);
    }
  }
  const reader: Reader = { id: actor.id, role: actor.role, departments };

  let fromClubs: Promise<{ data: unknown; error: { message: string } | null }> =
    Promise.resolve({ data: [], error: null });
  if (actor.role === "club") {
    fromClubs = Promise.resolve(
      supabaseAdmin
        .from("announcements")
        .select(ANNOUNCEMENT_COLUMNS)
        .eq("club_id", actor.id)
        .order("created_at", { ascending: false })
        .limit(100)
    );
  } else if (actor.role === "student") {
    // Clubs whose events this student registered for, those events, and
    // clubs the student joined (club_members; ignored until it exists).
    const [{ data: regs }, { data: joined }, { data: followed }] =
      await Promise.all([
        supabaseAdmin
          .from("event_participants")
          .select("event_id")
          .ilike("email", actor.email)
          .limit(500),
        supabaseAdmin
          .from("club_members")
          .select("club_id")
          .eq("user_id", actor.id)
          .eq("status", "active"),
        supabaseAdmin
          .from("club_follows")
          .select("club_id")
          .eq("user_id", actor.id),
      ]);
    const eventIds = [...new Set((regs ?? []).map((r) => r.event_id))];
    const memberOf = [...(joined ?? []), ...(followed ?? [])].map(
      (m) => m.club_id as string
    );
    if (eventIds.length || memberOf.length) {
      const { data: evs } = eventIds.length
        ? await supabaseAdmin
            .from("events")
            .select("id, club_id")
            .in("id", eventIds)
        : { data: [] as { id: string; club_id: string | null }[] };
      const clubIds = [
        ...new Set(
          [...(evs ?? []).map((e) => e.club_id), ...memberOf].filter(Boolean)
        ),
      ];
      if (clubIds.length) {
        fromClubs = Promise.resolve(
          supabaseAdmin
            .from("announcements")
            .select(ANNOUNCEMENT_COLUMNS)
            .in("club_id", clubIds)
            .eq("is_active", true)
            .order("created_at", { ascending: false })
            .limit(100)
        ).then((r) => ({
          ...r,
          // Event notices only for events the student is in.
          data: ((r.data ?? []) as { event_id: string | null }[]).filter(
            (a) => !a.event_id || eventIds.includes(a.event_id)
          ),
        }));
      }
    }
  }

  const [a, b] = await Promise.all([college, fromClubs]);
  if (a.error || b.error) {
    logger.error("[announcements] read error:", (a.error ?? b.error)!.message);
    return serverError("Could not load announcements");
  }
  const now = Date.now();
  const all: Announcement[] = [
    ...toAnnouncements(a.data)
      .filter((x) => isForReader(x, reader, now))
      .slice(0, 50),
    ...toAnnouncements(b.data),
  ].sort(
    (x, y) =>
      Number(y.kind === "urgent") - Number(x.kind === "urgent") ||
      (y.publish_at ?? y.created_at).localeCompare(x.publish_at ?? x.created_at)
  );

  // Read receipts (table may not exist yet: then nothing is marked read).
  const ids = all.map((x) => x.id);
  if (ids.length) {
    const { data: reads } = await supabaseAdmin
      .from("announcement_reads")
      .select("announcement_id")
      .eq("user_id", actor.id)
      .in("announcement_id", ids);
    const seen = new Set((reads ?? []).map((r) => r.announcement_id as string));
    for (const x of all) x.read = seen.has(x.id);
  }
  return ok({ announcements: all });
}

export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor) return unauthorized("Not authenticated");
  if (actor.role !== "club") {
    return forbidden("Only clubs post notices here");
  }
  const parsed = announcementSchema.safeParse(
    (await req.json().catch(() => null)) ?? {}
  );
  if (!parsed.success) return validationError(parsed.error.issues);
  if (parsed.data.event_id) {
    const { data: ev } = await supabaseAdmin
      .from("events")
      .select("club_id")
      .eq("id", parsed.data.event_id)
      .maybeSingle();
    if (!ev) return notFound("Event not found");
    if (ev.club_id !== actor.id) return forbidden("Not your club's event");
  }
  const { data, error } = await supabaseAdmin
    .from("announcements")
    .insert({
      title: parsed.data.title,
      body: parsed.data.body,
      audience: "students",
      event_id: parsed.data.event_id ?? null,
      club_id: actor.id,
      created_by: actor.id,
    })
    .select(ANNOUNCEMENT_COLUMNS)
    .single();
  if (error) {
    logger.error("[announcements] insert error:", error.message);
    return serverError("Could not post the notice");
  }
  await audit({
    actor,
    action: "announcement.create",
    entity: "announcement",
    entityId: (data as { id: string }).id,
    details: { title: parsed.data.title, event_id: parsed.data.event_id },
  });
  return created({ announcement: toAnnouncements([data])[0] });
}

export async function PATCH(req: Request) {
  const actor = await getActor();
  if (!actor) return unauthorized("Not authenticated");
  if (actor.role !== "club") return forbidden("Only clubs edit notices here");
  const parsed = updateAnnouncementSchema.safeParse(
    (await req.json().catch(() => null)) ?? {}
  );
  if (!parsed.success) return validationError(parsed.error.issues);
  const { id, ...change } = parsed.data;
  if (!id) return badRequest("Which notice?");
  const { data, error } = await supabaseAdmin
    .from("announcements")
    .update(change)
    .eq("id", id)
    .eq("club_id", actor.id)
    .select(ANNOUNCEMENT_COLUMNS)
    .maybeSingle();
  if (error) {
    logger.error("[announcements] update error:", error.message);
    return serverError("Could not update the notice");
  }
  if (!data) return notFound("Notice not found");
  return ok({ announcement: toAnnouncements([data])[0] });
}
