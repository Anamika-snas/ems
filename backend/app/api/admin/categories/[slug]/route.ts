/**
 * app/api/admin/categories/[slug]/route.ts
 *
 * PATCH → rename, reorder, hide or restore a category. Hidden categories
 * stay on old events; clubs just can't pick them. Nothing is deleted.
 */

import logger from "@/lib/logger";
import { requireAdmin } from "@/lib/auth/require-admin";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { updateCategorySchema } from "@/lib/api/schemas";
import { audit } from "@/lib/audit/log";
import { notFound, ok, serverError, validationError } from "@/lib/api/response";

type RouteContext = { params: Promise<{ slug: string }> };

export async function PATCH(req: Request, { params }: RouteContext) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;
  const { slug } = await params;
  const parsed = updateCategorySchema.safeParse(
    (await req.json().catch(() => null)) ?? {}
  );
  if (!parsed.success) return validationError(parsed.error.issues);
  const { data, error } = await supabaseAdmin
    .from("event_categories")
    .update(parsed.data)
    .eq("slug", slug)
    .select("slug, label, sort_order, is_active")
    .maybeSingle();
  if (error) {
    logger.error("[admin/categories] update error:", error.message);
    return serverError("Could not update the category");
  }
  if (!data) return notFound("Category not found");
  await audit({
    actor: { ...guard.admin, role: "admin" },
    action: "category.update",
    entity: "category",
    entityId: slug,
    details: parsed.data,
  });
  return ok({ category: data });
}
