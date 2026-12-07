/**
 * app/api/admin/departments/[id]/route.ts
 *
 * PATCH → rename, change branch codes, or remove / restore (is_active).
 * Removed departments stay linked to their past events.
 */

import { audit } from "@/lib/audit/log";
import logger from "@/lib/logger";
import { requireAdmin } from "@/lib/auth/require-admin";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { eventIdSchema, updateDepartmentSchema } from "@/lib/api/schemas";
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
  if (!eventIdSchema.safeParse(id).success) return badRequest("Invalid id");

  const body = await req.json().catch(() => null);
  const parsed = updateDepartmentSchema.safeParse(body ?? {});
  if (!parsed.success) return validationError(parsed.error.issues);

  const { data, error } = await supabaseAdmin
    .from("departments")
    .update({ ...parsed.data, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("id, code, name, branch_codes, is_active")
    .maybeSingle();
  if (error) {
    if (error.code === "23505")
      return conflict("A department with this code exists");
    logger.error("[admin/departments] update error:", error.message);
    return serverError("Could not save the department");
  }
  if (!data) return notFound("Department not found");
  await audit({
    actor: { ...guard.admin, role: "admin" },
    action: "department.update",
    entity: "department",
    entityId: id,
    details: parsed.data,
  });
  return ok({ department: data });
}
