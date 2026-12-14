/**
 * app/api/clubs/[id]/stats/route.ts
 *
 * GET → one active club's public numbers:
 *       { members, conducted, ongoing, upcoming, participants }
 */

import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { clubStats } from "@/lib/clubs/stats";
import { eventIdSchema } from "@/lib/api/schemas";
import { badRequest, notFound, ok, serverError } from "@/lib/api/response";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: RouteContext) {
  const { id } = await params;
  if (!eventIdSchema.safeParse(id).success) return badRequest("Invalid club");

  const { data: club, error } = await supabaseAdmin
    .from("clubs")
    .select("id")
    .eq("id", id)
    .eq("is_active", true)
    .maybeSingle();
  if (error) return serverError("Could not load club");
  if (!club) return notFound("Club not found");

  try {
    return ok({ stats: await clubStats(id) });
  } catch (e) {
    logger.error("[clubs/stats]", e instanceof Error ? e.message : e);
    return serverError("Could not load club numbers");
  }
}
