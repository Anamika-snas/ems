/**
 * app/api/clubs/[id]/follow/route.ts
 *
 * Following a club: its notices and recruitment news reach the student
 * without joining. Students only.
 *   GET → { available, following, followers }   POST → follow
 *   DELETE → unfollow
 */

import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getActor } from "@/lib/auth/actor";
import { requireStudent } from "@/lib/auth/require-student";
import { eventIdSchema } from "@/lib/api/schemas";
import { badRequest, notFound, ok, serverError } from "@/lib/api/response";

type RouteContext = { params: Promise<{ id: string }> };

const followers = (clubId: string) =>
  supabaseAdmin
    .from("club_follows")
    .select("user_id", { count: "exact", head: true })
    .eq("club_id", clubId);

export async function GET(_req: Request, { params }: RouteContext) {
  const { id } = await params;
  if (!eventIdSchema.safeParse(id).success) return badRequest("Invalid club");
  const { count, error } = await followers(id);
  if (error) return ok({ available: false, following: false, followers: 0 });
  const actor = await getActor();
  const { data } = actor
    ? await supabaseAdmin
        .from("club_follows")
        .select("club_id")
        .eq("club_id", id)
        .eq("user_id", actor.id)
        .maybeSingle()
    : { data: null };
  return ok({ available: true, following: !!data, followers: count ?? 0 });
}

export async function POST(_req: Request, { params }: RouteContext) {
  const guard = await requireStudent();
  if (guard.error) return guard.error;
  const { id } = await params;
  if (!eventIdSchema.safeParse(id).success) return badRequest("Invalid club");
  const { data: club } = await supabaseAdmin
    .from("clubs")
    .select("id")
    .eq("id", id)
    .eq("is_active", true)
    .maybeSingle();
  if (!club) return notFound("Club not found");
  const { error } = await supabaseAdmin
    .from("club_follows")
    .upsert(
      { club_id: id, user_id: guard.student.id },
      { onConflict: "club_id,user_id", ignoreDuplicates: true }
    );
  if (error) {
    logger.error("[follow]", error.message);
    return serverError("Could not follow the club");
  }
  return ok({ following: true, followers: (await followers(id)).count ?? 0 });
}

export async function DELETE(_req: Request, { params }: RouteContext) {
  const guard = await requireStudent();
  if (guard.error) return guard.error;
  const { id } = await params;
  if (!eventIdSchema.safeParse(id).success) return badRequest("Invalid club");
  const { error } = await supabaseAdmin
    .from("club_follows")
    .delete()
    .eq("club_id", id)
    .eq("user_id", guard.student.id);
  if (error) {
    logger.error("[unfollow]", error.message);
    return serverError("Could not unfollow the club");
  }
  return ok({ following: false, followers: (await followers(id)).count ?? 0 });
}
