/**
 * app/api/admin/resources/route.ts
 *
 * The admin keeps the list of venues and equipment.
 *   GET   → { available, resources }   (inactive ones too)
 *   POST  → resourceSchema             add one
 *   PATCH ?id= → partial resourceSchema  edit, or { is_active: false } to retire
 * Resources are never deleted, so booking history stays intact.
 */

import { audit } from "@/lib/audit/log";
import logger from "@/lib/logger";
import { requireAdmin } from "@/lib/auth/require-admin";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { isMissing } from "@/lib/auth/require-staff";
import { resourceEditSchema, resourceSchema } from "@/lib/admin/resources";
import { eventIdSchema } from "@/lib/api/schemas";
import {
  badRequest,
  conflict,
  created,
  notFound,
  ok,
  serverError,
  validationError,
} from "@/lib/api/response";

export async function GET() {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;
  const { data, error } = await supabaseAdmin
    .from("resources")
    .select("*")
    .order("kind")
    .order("name");
  if (error) {
    if (isMissing(error.code)) return ok({ available: false, resources: [] });
    return serverError("Could not load resources");
  }
  return ok({ available: true, resources: data ?? [] });
}

export async function POST(req: Request) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;
  const parsed = resourceSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return validationError(parsed.error.issues);
  const { data, error } = await supabaseAdmin
    .from("resources")
    .insert(parsed.data)
    .select("*")
    .single();
  if (error) {
    if (error.code === "23505")
      return conflict("A resource with this name exists");
    if (isMissing(error.code))
      return badRequest("Resources are not set up yet");
    logger.error("[admin/resources] insert:", error.message);
    return serverError("Could not add the resource");
  }
  await audit({
    actor: { ...guard.admin, role: "admin" },
    action: "resource.create",
    entity: "resource",
    entityId: data.id,
    details: { name: data.name, kind: data.kind },
  });
  return created({ resource: data });
}

export async function PATCH(req: Request) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!eventIdSchema.safeParse(id).success)
    return badRequest("Invalid resource");
  const parsed = resourceEditSchema.safeParse(
    await req.json().catch(() => null)
  );
  if (!parsed.success) return validationError(parsed.error.issues);

  const { data: before } = await supabaseAdmin
    .from("resources")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (!before) return notFound("Resource not found");
  const { data, error } = await supabaseAdmin
    .from("resources")
    .update(parsed.data)
    .eq("id", id)
    .select("*")
    .single();
  if (error) {
    if (error.code === "23505")
      return conflict("A resource with this name exists");
    return serverError("Could not save the resource");
  }
  const changes = Object.fromEntries(
    Object.keys(parsed.data)
      .filter((k) => before[k] !== data[k])
      .map((k) => [k, { before: before[k], after: data[k] }])
  );
  await audit({
    actor: { ...guard.admin, role: "admin" },
    action: "resource.update",
    entity: "resource",
    entityId: id,
    details: { name: data.name, changes },
  });
  return ok({ resource: data });
}
