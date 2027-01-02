/**
 * app/api/clubs/[id]/membership/route.ts
 *
 * A student's membership of a club. Joining is by application only
 * (/api/clubs/[id]/apply), decided by the club.
 *   GET    → { member: boolean, members: number | null, available: boolean }
 *            (available is false until club membership is set up)
 *   DELETE → leave
 */

import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getActor } from "@/lib/auth/actor";
import { memberCount } from "@/lib/clubs/stats";
import { eventIdSchema } from "@/lib/api/schemas";
import {
  badRequest,
  notFound,
  ok,
  serverError,
  SIGNED_OUT,
  unauthorized,
} from "@/lib/api/response";

type RouteContext = { params: Promise<{ id: string }> };

async function activeClub(id: string) {
  if (!eventIdSchema.safeParse(id).success)
    return { error: badRequest("Invalid club") };
  const { data, error } = await supabaseAdmin
    .from("clubs")
    .select("id")
    .eq("id", id)
    .eq("is_active", true)
    .maybeSingle();
  if (error) return { error: serverError("Could not load club") };
  if (!data) return { error: notFound("Club not found") };
  return { error: null };
}

export async function GET(_req: Request, { params }: RouteContext) {
  const { id } = await params;
  const club = await activeClub(id);
  if (club.error) return club.error;

  const members = await memberCount(id);
  if (members === null) return ok({ member: false, members, available: false });

  const actor = await getActor();
  if (!actor || actor.role !== "student")
    return ok({ member: false, members, available: true });

  const { data } = await supabaseAdmin
    .from("club_members")
    .select("id")
    .eq("club_id", id)
    .eq("user_id", actor.id)
    .eq("status", "active")
    .maybeSingle();
  return ok({ member: !!data, members, available: true });
}

export async function DELETE(_req: Request, { params }: RouteContext) {
  const { id } = await params;
  const actor = await getActor();
  if (!actor) return unauthorized(SIGNED_OUT);
  if (!eventIdSchema.safeParse(id).success) return badRequest("Invalid club");

  // Soft leave: the row stays (status removed) so history isn't lost.
  const { error } = await supabaseAdmin
    .from("club_members")
    .update({ status: "removed" })
    .eq("club_id", id)
    .eq("user_id", actor.id);
  if (error) {
    logger.error("[membership] leave", error.message);
    return serverError("Could not leave the club");
  }
  return ok({ member: false, members: await memberCount(id) });
}
