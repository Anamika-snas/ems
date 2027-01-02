/**
 * app/api/admin/events/[id]/review/route.ts
 *
 * POST { action, feedback? } — the admin moves an event through its life:
 *   start            submitted → under review (the club can't edit meanwhile)
 *   approve          → approved (goes public at publish_at, else now)
 *   reject           → sent back to the club with feedback (required)
 *   request_changes  → sent back asking for changes (feedback required);
 *                      the club edits and submits again
 *   cancel           an approved event is called off (reason required);
 *                      registered students see a notice on the event
 *   comment          a review note only; nothing else changes
 *   publish_results  winners show on the public site (event must have ended)
 *   hide_results     take published results down again
 *   archive / unarchive
 */

import { audit } from "@/lib/audit/log";
import logger from "@/lib/logger";
import { requireAdmin } from "@/lib/auth/require-admin";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { isLive } from "@/lib/events/visibility";
import { notifyClubAudience } from "@/lib/notifications";
import { hasEnded } from "@/lib/events/lifecycle";
import { announceChanges, rememberDetails } from "@/lib/events/notify-changes";
import { eventIdSchema, eventReviewSchema } from "@/lib/api/schemas";
import {
  badRequest,
  conflict,
  notFound,
  ok,
  serverError,
  validationError,
} from "@/lib/api/response";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: RouteContext) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;

  const { id } = await params;
  if (!eventIdSchema.safeParse(id).success)
    return badRequest("Invalid event id");

  const body = await req.json().catch(() => null);
  const parsed = eventReviewSchema.safeParse(body ?? {});
  if (!parsed.success) return validationError(parsed.error.issues);
  const { action, feedback } = parsed.data;

  const { data: event, error } = await supabaseAdmin
    .from("events")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) {
    logger.error("[review] load error:", error.message);
    return serverError("Could not update the event");
  }
  if (!event) return notFound("Event not found");

  const now = new Date().toISOString();
  const reviewed = { reviewed_at: now, reviewed_by: guard.admin.id };
  let update: Record<string, unknown>;

  switch (action) {
    case "start":
      if (event.status !== "pending_approval") {
        return conflict("Only submitted events can be put under review");
      }
      update = { status: "under_review" };
      break;
    case "approve":
      if (event.status === "cancelled")
        return conflict("A cancelled event can't be approved again");
      update = {
        status: "approved",
        review_feedback: feedback ?? null,
        ...reviewed,
        ...("changes_requested_at" in event
          ? { changes_requested_at: null }
          : {}),
      };
      break;
    case "reject":
      if (event.status === "cancelled")
        return conflict("This event is already cancelled");
      update = {
        status: "rejected",
        review_feedback: feedback,
        ...reviewed,
        ...("changes_requested_at" in event
          ? { changes_requested_at: null }
          : {}),
      };
      break;
    case "request_changes":
      if (
        !["pending_approval", "under_review", "approved"].includes(event.status)
      )
        return conflict("Only submitted or approved events can be sent back");
      if (!("changes_requested_at" in event))
        return conflict("Run the admin governance migration first");
      update = {
        status: "rejected",
        review_feedback: feedback,
        changes_requested_at: now,
        ...reviewed,
      };
      break;
    case "cancel":
      if (event.status !== "approved")
        return conflict("Only an approved event can be cancelled");
      if (hasEnded(event)) return conflict("This event has already ended");
      if (!("cancelled_at" in event))
        return conflict("Run the admin governance migration first");
      update = {
        status: "cancelled",
        cancelled_at: now,
        cancel_reason: feedback,
      };
      break;
    case "comment":
      await audit({
        actor: { ...guard.admin, role: "admin" },
        action: "event.comment",
        entity: "event",
        entityId: id,
        details: { name: event.name, feedback },
      });
      return ok({ event });
    case "publish_results": {
      if (event.status !== "approved")
        return conflict("Approve the event first");
      if (!hasEnded(event))
        return conflict("Results can be published after the event ends");
      const { count } = await supabaseAdmin
        .from("event_winners")
        .select("id", { count: "exact", head: true })
        .eq("event_id", id);
      if (!count) return conflict("No winners have been declared yet");
      update = { results_status: "published", results_published_at: now };
      break;
    }
    case "hide_results":
      if (event.results_status !== "published")
        return conflict("The results are not public");
      update = { results_status: "submitted", results_published_at: null };
      break;
    case "archive":
      update = { archived_at: now };
      break;
    case "unarchive":
      update = { archived_at: null };
      break;
  }

  if (typeof update.status === "string")
    Object.assign(update, rememberDetails(event, update.status));

  const { data: saved, error: upErr } = await supabaseAdmin
    .from("events")
    .update({ ...update, updated_at: now })
    .eq("id", id)
    .select("*")
    .single();
  if (upErr) {
    logger.error("[review] update error:", upErr.message);
    return serverError("Could not update the event");
  }
  logger.info(`[review] ${guard.admin.email} ${action} event ${id}`);

  if (action === "approve") {
    await announceChanges(event, saved);
    // First approval of an event that is public now: tell the club's
    // followers and members.
    if (event.status !== "approved" && saved.club_id && isLive(saved))
      await notifyClubAudience(saved.club_id, {
        kind: "new_event",
        title: `New event: ${saved.name}`,
        body: "From a club you follow or joined.",
        href: `/events/${id}`,
        event_id: id,
        dedupe_key: `new:${id}`,
      });
  }

  if (action === "cancel") {
    // Reuse the event-notice feed: everyone registered sees this notice.
    const { error: noticeErr } = await supabaseAdmin
      .from("announcements")
      .insert({
        title: `${event.name ?? "Event"} is cancelled`,
        body: feedback ?? "This event has been cancelled.",
        audience: "students",
        club_id: event.club_id ?? null,
        event_id: id,
        created_by: guard.admin.id,
      });
    if (noticeErr) logger.warn("[review] cancel notice:", noticeErr.message);
  }

  await audit({
    actor: { ...guard.admin, role: "admin" },
    action: `event.${action}`,
    entity: "event",
    entityId: id,
    details: {
      name: event.name,
      club_id: event.club_id ?? null,
      ...(feedback ? { feedback } : {}),
      ...("status" in update
        ? {
            changes: { status: { before: event.status, after: update.status } },
          }
        : {}),
    },
  });
  return ok({ event: saved });
}
