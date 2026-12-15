/**
 * app/api/clubs/[id]/membership/route.ts
 *
 * Joining a club from its public page. Students only.
 *   GET    → { member: boolean, members: number | null, available: boolean }
 *            (available is false until club membership is set up)
 *   POST   → join (re-joining after leaving reactivates the row)
 *            Only for clubs open to join; others take applications
 *            (/api/clubs/[id]/apply) or no one for now.
 *   DELETE → leave
 */

import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getActor } from "@/lib/auth/actor";
import { memberCount } from "@/lib/clubs/stats";
import { eventIdSchema } from "@/lib/api/schemas";
import {
  badRequest,
  conflict,
  forbidden,
  notFound,
  ok,
  serverError,
  unauthorized,
} from "@/lib/api/response";

type RouteContext = { params: Promise<{ id: string }> };

async function activeClub(id: string) {
  if (!eventIdSchema.safeParse(id).success)
    return { error: badRequest("Invalid club") };
  const { data, error } = await supabaseAdmin
    .from("clubs")
    .select("*")
    .eq("id", id)
    .eq("is_active", true)
    .maybeSingle();
  if (error) return { error: serverError("Could not load club") };
  if (!data) return { error: notFound("Club not found") };
  // Before the student portal migration every club is open to join.
  return { error: null, joinMode: (data.join_mode as string) ?? "open" };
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

export async function POST(_req: Request, { params }: RouteContext) {
  const { id } = await params;
  const actor = await getActor();
  if (!actor) return unauthorized("Sign in to join");
  if (actor.role !== "student")
    return forbidden("Only students can join clubs");
  const club = await activeClub(id);
  if (club.error) return club.error;
  if (club.joinMode !== "open")
    return conflict(
      club.joinMode === "apply"
        ? "This club takes applications. Apply to join."
        : "This club isn't taking new members right now."
    );

  const { data: user } = await supabaseAdmin
    .from("users")
    .select("full_name, first_name, last_name")
    .eq("id", actor.id)
    .maybeSingle();
  const name =
    user?.full_name ||
    [user?.first_name, user?.last_name].filter(Boolean).join(" ") ||
    null;

  const { error } = await supabaseAdmin.from("club_members").upsert(
    {
      club_id: id,
      user_id: actor.id,
      email: actor.email,
      name,
      status: "active",
      joined_at: new Date().toISOString(),
    },
    { onConflict: "club_id,user_id" }
  );
  if (error) {
    logger.error("[membership] join", error.message);
    return serverError("Could not join the club");
  }
  return ok({ member: true, members: await memberCount(id) });
}

export async function DELETE(_req: Request, { params }: RouteContext) {
  const { id } = await params;
  const actor = await getActor();
  if (!actor) return unauthorized("Not authenticated");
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
