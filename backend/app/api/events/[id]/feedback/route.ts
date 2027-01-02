/**
 * app/api/events/[id]/feedback/route.ts
 *
 * Feedback on an event, from people who were there.
 *   GET  → students: { available, can_give, reason, anonymous_allowed, mine }
 *          the club running it / admin: { available, count, averages, items }
 *          (names are left out of anonymous feedback, for the admin too)
 *   POST → a student checked in to the event rates it once, after it ends
 */

import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getActor } from "@/lib/auth/actor";
import { requireEventManager } from "@/lib/auth/require-event-manager";
import { requireStudent } from "@/lib/auth/require-student";
import { isMissing } from "@/lib/auth/require-staff";
import { hasEnded } from "@/lib/events/lifecycle";
import { attendedAt } from "@/lib/student/records";
import { feedbackAverages, feedbackSchema } from "@/lib/student/schemas";
import { eventIdSchema } from "@/lib/api/schemas";
import {
  badRequest,
  conflict,
  created,
  forbidden,
  notFound,
  ok,
  serverError,
  SIGNED_OUT,
  unauthorized,
  validationError,
} from "@/lib/api/response";

type RouteContext = { params: Promise<{ id: string }> };
const SCORES = "overall, organization, speaker, venue, comments, anonymous";

async function loadEvent(id: string) {
  const { data } = await supabaseAdmin
    .from("events")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  return data;
}

async function forManager(eventId: string) {
  const { data, error } = await supabaseAdmin
    .from("event_feedback")
    .select(`${SCORES}, created_at, users(full_name, email)`)
    .eq("event_id", eventId)
    .order("created_at", { ascending: false })
    .limit(1000);
  if (error) {
    if (isMissing(error.code))
      return ok({ available: false, count: 0, averages: null, items: [] });
    logger.error("[feedback] list:", error.message);
    return serverError("Could not load feedback");
  }
  const rows = (data ?? []) as unknown as (Record<string, number | null> & {
    anonymous: boolean;
    users: { full_name: string | null; email: string } | null;
  })[];
  return ok({
    available: true,
    count: rows.length,
    averages: feedbackAverages(rows as never),
    // Only named fields leave, so a sender's id can't slip out.
    items: rows.map((r) => ({
      overall: r.overall,
      organization: r.organization,
      speaker: r.speaker,
      venue: r.venue,
      comments: r.comments,
      anonymous: r.anonymous,
      name: r.anonymous ? null : r.users?.full_name || r.users?.email || null,
      // The exact time could identify an anonymous sender.
      created_at: r.anonymous ? null : r.created_at,
    })),
  });
}

export async function GET(_req: Request, { params }: RouteContext) {
  const { id } = await params;
  if (!eventIdSchema.safeParse(id).success) return badRequest("Invalid event");
  const actor = await getActor();
  if (!actor) return unauthorized(SIGNED_OUT);
  if (actor.role !== "student") {
    const guard = await requireEventManager(id, { readOnly: true });
    return guard.error ?? forManager(id);
  }

  const ev = await loadEvent(id);
  if (!ev) return notFound("Event not found");
  const [mine, at] = await Promise.all([
    supabaseAdmin
      .from("event_feedback")
      .select(SCORES)
      .eq("event_id", id)
      .eq("user_id", actor.id)
      .maybeSingle(),
    attendedAt(id, actor.email),
  ]);
  if (mine.error) return ok({ available: false, can_give: false, mine: null });
  const reason = !at
    ? "Only people who were checked in can give feedback."
    : !hasEnded(ev)
      ? "Feedback opens when the event ends."
      : null;
  return ok({
    available: true,
    attended: !!at,
    can_give: !reason && !mine.data,
    reason,
    anonymous_allowed: ev.anonymous_feedback !== false,
    mine: mine.data,
  });
}

export async function POST(req: Request, { params }: RouteContext) {
  const { id } = await params;
  if (!eventIdSchema.safeParse(id).success) return badRequest("Invalid event");
  const guard = await requireStudent();
  if (guard.error) return guard.error;
  const parsed = feedbackSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return validationError(parsed.error.issues);

  const ev = await loadEvent(id);
  if (!ev) return notFound("Event not found");
  if (!(await attendedAt(id, guard.student.email)))
    return forbidden("Only people who were checked in can give feedback.");
  if (!hasEnded(ev)) return conflict("Feedback opens when the event ends.");
  if (parsed.data.anonymous && ev.anonymous_feedback === false)
    return badRequest("This event doesn't take anonymous feedback.");

  const { error } = await supabaseAdmin
    .from("event_feedback")
    .insert({ ...parsed.data, event_id: id, user_id: guard.student.id });
  if (error) {
    if (error.code === "23505")
      return conflict("You already gave feedback for this event.");
    logger.error("[feedback] insert:", error.message);
    return serverError("Could not save your feedback");
  }
  return created({ saved: true });
}
