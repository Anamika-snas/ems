/**
 * app/api/announcements/route.ts
 *
 * GET   → announcements for the signed-in user:
 *           students  college-wide (all / students) + notices from clubs
 *                     for events they registered for
 *           clubs     college-wide (all / clubs) + their own notices
 *           staff     college-wide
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
  toAnnouncements,
  type Announcement,
} from "@/lib/announcements";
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

  const audience =
    actor.role === "student"
      ? ["all", "students"]
      : actor.role === "club"
        ? ["all", "clubs"]
        : ["all", "students", "clubs"];
  const college = supabaseAdmin
    .from("announcements")
    .select(ANNOUNCEMENT_COLUMNS)
    .is("club_id", null)
    .eq("is_active", true)
    .in("audience", audience)
    .order("created_at", { ascending: false })
    .limit(50);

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
    // Clubs whose events this student registered for, and those events.
    const { data: regs } = await supabaseAdmin
      .from("event_participants")
      .select("event_id")
      .ilike("email", actor.email)
      .limit(500);
    const eventIds = [...new Set((regs ?? []).map((r) => r.event_id))];
    if (eventIds.length) {
      const { data: evs } = await supabaseAdmin
        .from("events")
        .select("id, club_id")
        .in("id", eventIds);
      const clubIds = [
        ...new Set((evs ?? []).map((e) => e.club_id).filter(Boolean)),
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
  const all: Announcement[] = [
    ...toAnnouncements(a.data),
    ...toAnnouncements(b.data),
  ].sort((x, y) => y.created_at.localeCompare(x.created_at));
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
