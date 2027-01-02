/**
 * app/api/admin/departments/route.ts
 *
 * GET  → every department, removed ones too, with how many events each runs.
 * POST → add a department.
 * Students and the public read active departments straight from the
 * database (read-only policy), so no public route is needed.
 */

import { audit } from "@/lib/audit/log";
import logger from "@/lib/logger";
import { requireAdmin } from "@/lib/auth/require-admin";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { readAll } from "@/lib/supabase/read-all";
import { createDepartmentSchema } from "@/lib/api/schemas";
import {
  conflict,
  created,
  ok,
  serverError,
  validationError,
} from "@/lib/api/response";
import type { Department } from "@/types/api";

export async function GET() {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;

  const [{ data, error }, { data: evs }] = await Promise.all([
    supabaseAdmin
      .from("departments")
      .select("id, code, name, branch_codes, is_active")
      .order("code"),
    readAll((from, to) =>
      supabaseAdmin
        .from("events")
        .select("organising_department_id")
        .not("organising_department_id", "is", null)
        .order("id")
        .range(from, to)
    ),
  ]);
  if (error) {
    logger.error("[admin/departments] list error:", error.message);
    return serverError("Could not load departments");
  }
  const counts = new Map<string, number>();
  for (const e of evs ?? []) {
    const k = e.organising_department_id as string;
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const departments: Department[] = (data ?? []).map((d) => ({
    ...d,
    branch_codes: d.branch_codes ?? [],
    events: counts.get(d.id) ?? 0,
  }));
  return ok({ departments });
}

export async function POST(req: Request) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;

  const body = await req.json().catch(() => null);
  const parsed = createDepartmentSchema.safeParse(body ?? {});
  if (!parsed.success) return validationError(parsed.error.issues);

  const { data, error } = await supabaseAdmin
    .from("departments")
    .insert(parsed.data)
    .select("id, code, name, branch_codes, is_active")
    .single();
  if (error) {
    if (error.code === "23505")
      return conflict("A department with this code exists");
    logger.error("[admin/departments] insert error:", error.message);
    return serverError("Could not add the department");
  }
  await audit({
    actor: { ...guard.admin, role: "admin" },
    action: "department.create",
    entity: "department",
    entityId: data.id,
    details: { code: data.code },
  });
  return created({ department: { ...data, events: 0 } });
}
