/**
 * app/api/oversight/events/[id]/history/route.ts
 *
 * GET → { history }  everything recorded about one event in the audit
 * log (submissions, reviews, comments, cancellations, edits), oldest first.
 */

import logger from "@/lib/logger";
import { requireStaff, staffCanSee } from "@/lib/auth/require-staff";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { eventIdSchema } from "@/lib/api/schemas";
import {
  badRequest,
  forbidden,
  notFound,
  ok,
  serverError,
} from "@/lib/api/response";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: RouteContext) {
  const guard = await requireStaff();
  if (guard.error) return guard.error;
  const { id } = await params;
  if (!eventIdSchema.safeParse(id).success)
    return badRequest("Invalid event id");

  const { data: event } = await supabaseAdmin
    .from("events")
    .select("id, club_id")
    .eq("id", id)
    .maybeSingle();
  if (!event) return notFound("Event not found");
  if (!staffCanSee(guard.staff, event.club_id))
    return forbidden("Not one of your clubs");

  const { data, error } = await supabaseAdmin
    .from("audit_logs")
    .select("id, actor_email, actor_role, action, details, created_at")
    .eq("entity", "event")
    .eq("entity_id", id)
    .order("created_at", { ascending: true })
    .limit(300);
  if (error) {
    logger.error("[oversight/history]", error.message);
    return serverError("Could not load the history");
  }
  return ok({ history: data ?? [] });
}
