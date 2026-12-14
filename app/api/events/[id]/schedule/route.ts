/**
 * app/api/events/[id]/schedule/route.ts
 *
 * GET → the published schedule of a public event (approved and live).
 *       Empty when the club hasn't published one.
 */

import { supabaseAdmin } from "@/lib/supabase/admin";
import { eventIdSchema } from "@/lib/api/schemas";
import { badRequest, notFound, ok } from "@/lib/api/response";
import { isLive } from "@/lib/events/visibility";
import { SESSION_COLUMNS } from "@/lib/events/schedule";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: RouteContext) {
  const { id } = await params;
  if (!eventIdSchema.safeParse(id).success) return badRequest("Invalid event");

  const { data: ev, error } = await supabaseAdmin
    .from("events")
    .select("id, status, publish_at, schedule_published_at")
    .eq("id", id)
    .maybeSingle();
  // Column missing (migration not applied) → no schedule yet.
  if (error) return ok({ sessions: [] });
  if (!ev || !isLive(ev)) return notFound("Event not found");
  if (!ev.schedule_published_at) return ok({ sessions: [] });

  const { data } = await supabaseAdmin
    .from("event_sessions")
    .select(SESSION_COLUMNS)
    .eq("event_id", id)
    .order("starts_at")
    .order("position");
  return ok({ sessions: data ?? [], updated_at: ev.schedule_published_at });
}
