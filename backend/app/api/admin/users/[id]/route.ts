/**
 * app/api/admin/users/[id]/route.ts
 *
 * PATCH → block/unblock an account ({ is_active }) and/or change its role
 * ({ role }). A blocked account cannot sign in, and an open session ends
 * within a minute. The admin cannot block or demote their own account, so
 * the console can never be locked out by mistake.
 */

import { audit } from "@/lib/audit/log";
import logger from "@/lib/logger";
import { requireAdmin } from "@/lib/auth/require-admin";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { adminUpdateUserSchema, eventIdSchema } from "@/lib/api/schemas";
import {
  badRequest,
  conflict,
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
    return badRequest("Invalid user id");

  const body = await req.json().catch(() => null);
  const parsed = adminUpdateUserSchema.safeParse(body ?? {});
  if (!parsed.success) return validationError(parsed.error.issues);
  const { is_active, role } = parsed.data;

  if (id === guard.admin.id) {
    if (is_active === false)
      return badRequest("You can't block your own account");
    if (role && role !== "admin") {
      return badRequest("You can't remove your own admin role");
    }
  }

  // A club login is tied to a club record with the same id. Without one the
  // club pages have nothing to show, so clubs are made in "Add club".
  if (role === "club") {
    const { data: club, error: clubErr } = await supabaseAdmin
      .from("clubs")
      .select("id")
      .eq("id", id)
      .maybeSingle();
    if (clubErr) {
      logger.error("[admin/users] club lookup error:", clubErr.message);
      return serverError("Could not update the account");
    }
    if (!club) {
      return conflict(
        "This account has no club yet. Use Add club with this email: it creates the club and changes the role."
      );
    }
  }

  const update: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (is_active !== undefined) update.is_active = is_active;
  if (role !== undefined) update.role = role;

  const { data, error } = await supabaseAdmin
    .from("users")
    .update(update)
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) {
    logger.error("[admin/users] update error:", error.message);
    return serverError("Could not update the account");
  }
  if (!data) return notFound("Account not found");

  await audit({
    actor: { ...guard.admin, role: "admin" },
    action: "user.update",
    entity: "user",
    entityId: id,
    details: { is_active, role },
  });
  return ok({
    user: {
      id,
      ...(is_active !== undefined && { is_active }),
      ...(role && { role }),
    },
  });
}
