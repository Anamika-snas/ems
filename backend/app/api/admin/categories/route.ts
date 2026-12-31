/**
 * app/api/admin/categories/route.ts
 *
 * GET  → every event category (hidden ones too) with its event count.
 * POST → add a category. Clubs pick from the active ones.
 */

import logger from "@/lib/logger";
import { requireAdmin } from "@/lib/auth/require-admin";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { readAll } from "@/lib/supabase/read-all";
import { createCategorySchema } from "@/lib/api/schemas";
import { audit } from "@/lib/audit/log";
import {
  conflict,
  created,
  ok,
  serverError,
  validationError,
} from "@/lib/api/response";
import type { AdminCategory } from "@/types/api";

export async function GET() {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;
  const [{ data, error }, { data: evs }] = await Promise.all([
    supabaseAdmin
      .from("event_categories")
      .select("slug, label, sort_order, is_active")
      .order("sort_order"),
    readAll((from, to) =>
      supabaseAdmin
        .from("events")
        .select("category")
        .not("category", "is", null)
        .order("id")
        .range(from, to)
    ),
  ]);
  if (error) {
    logger.error("[admin/categories] list error:", error.message);
    return serverError("Could not load categories");
  }
  const counts = new Map<string, number>();
  for (const e of evs ?? []) {
    counts.set(e.category, (counts.get(e.category) ?? 0) + 1);
  }
  const categories: AdminCategory[] = (data ?? []).map((c) => ({
    ...c,
    events: counts.get(c.slug) ?? 0,
  }));
  return ok({ categories });
}

export async function POST(req: Request) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;
  const parsed = createCategorySchema.safeParse(
    (await req.json().catch(() => null)) ?? {}
  );
  if (!parsed.success) return validationError(parsed.error.issues);
  const slug =
    parsed.data.slug ??
    parsed.data.label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 40);
  if (!/^[a-z]/.test(slug)) return conflict("Start the name with a letter");
  const { data, error } = await supabaseAdmin
    .from("event_categories")
    .insert({
      slug,
      label: parsed.data.label,
      sort_order: parsed.data.sort_order ?? 90,
    })
    .select("slug, label, sort_order, is_active")
    .single();
  if (error) {
    if (error.code === "23505") return conflict("That category exists");
    logger.error("[admin/categories] insert error:", error.message);
    return serverError("Could not add the category");
  }
  await audit({
    actor: { ...guard.admin, role: "admin" },
    action: "category.create",
    entity: "category",
    entityId: slug,
    details: { label: data.label },
  });
  return created({ category: { ...data, events: 0 } });
}
