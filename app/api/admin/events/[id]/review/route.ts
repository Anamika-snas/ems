/**
 * app/api/admin/events/[id]/review/route.ts
 *
 * POST { action, feedback? } — the admin moves an event through its life:
 *   start            submitted → under review (the club can't edit meanwhile)
 *   approve          → approved (goes public at publish_at, else now)
 *   reject           → sent back to the club with feedback (required)
 *   publish_results  winners show on the public site (event must have ended)
 *   hide_results     take published results down again
 *   archive / unarchive
 */

import { audit } from "@/lib/audit/log";
import logger from "@/lib/logger";
import { requireAdmin } from "@/lib/auth/require-admin";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { hasEnded } from "@/lib/events/lifecycle";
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
      update = {
        status: "approved",
        review_feedback: feedback ?? null,
        ...reviewed,
      };
      break;
    case "reject":
      update = { status: "rejected", review_feedback: feedback, ...reviewed };
      break;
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
      update = { results_status: "submitted", results_published_at: null };
      break;
    case "archive":
      update = { archived_at: now };
      break;
    case "unarchive":
      update = { archived_at: null };
      break;
  }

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
  await audit({
    actor: { ...guard.admin, role: "admin" },
    action: `event.${action}`,
    entity: "event",
    entityId: id,
    details: feedback ? { feedback } : {},
  });
  return ok({ event: saved });
}
