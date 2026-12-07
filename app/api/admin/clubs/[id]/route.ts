/**
 * app/api/admin/clubs/[id]/route.ts
 *
 * PATCH → soft remove ({ is_active: false }) or restore ({ is_active: true })
 * a club. Removing hides the club from the public site and blocks its owner's
 * login; nothing is deleted, so restoring brings everything back.
 */

import { audit } from "@/lib/audit/log";
import logger from "@/lib/logger";
import { requireAdmin } from "@/lib/auth/require-admin";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { adminClubActiveSchema, eventIdSchema } from "@/lib/api/schemas";
import {
  badRequest,
  notFound,
  ok,
  serverError,
  validationError,
} from "@/lib/api/response";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: RouteContext) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;

  const { id } = await params;
  if (!eventIdSchema.safeParse(id).success)
    return badRequest("Invalid club id");

  const body = await req.json().catch(() => null);
  const parsed = adminClubActiveSchema.safeParse(body ?? {});
  if (!parsed.success) return validationError(parsed.error.issues);
  const { is_active } = parsed.data;
  const now = new Date().toISOString();

  const { data: club, error } = await supabaseAdmin
    .from("clubs")
    .update({ is_active, updated_at: now })
    .eq("id", id)
    .select("id, owner_id")
    .maybeSingle();
  if (error) {
    logger.error("[admin/clubs] is_active update error:", error.message);
    return serverError("Could not update the club");
  }
  if (!club) return notFound("Club not found");

  // The owner's login follows the club. Never touch an admin account here.
  if (club.owner_id && club.owner_id !== guard.admin.id) {
    const { error: userErr } = await supabaseAdmin
      .from("users")
      .update({ is_active, updated_at: now })
      .eq("id", club.owner_id)
      .neq("role", "admin");
    if (userErr) {
      logger.error("[admin/clubs] owner login update error:", userErr.message);
      return serverError("Club updated, but its login could not be changed");
    }
  }

  await audit({
    actor: { ...guard.admin, role: "admin" },
    action: is_active ? "club.restore" : "club.remove",
    entity: "club",
    entityId: club.id,
  });
  return ok({ club: { id: club.id, is_active } });
}
