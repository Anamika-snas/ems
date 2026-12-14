/**
 * app/api/clubs/[id]/announcements/route.ts
 *
 * GET → a club's public updates: its active club-wide notices (posted
 *       without an event). Notices about one event stay private to the
 *       students registered for it.
 */

import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { eventIdSchema } from "@/lib/api/schemas";
import { badRequest, ok, serverError } from "@/lib/api/response";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: RouteContext) {
  const { id } = await params;
  if (!eventIdSchema.safeParse(id).success) return badRequest("Invalid club");

  const { data, error } = await supabaseAdmin
    .from("announcements")
    .select("id, title, body, created_at")
    .eq("club_id", id)
    .is("event_id", null)
    .eq("is_active", true)
    .order("created_at", { ascending: false })
    .limit(30);
  if (error) {
    logger.error("[clubs/announcements]", error.message);
    return serverError("Could not load announcements");
  }
  return ok({ announcements: data ?? [] });
}
