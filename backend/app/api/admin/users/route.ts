/**
 * app/api/admin/users/route.ts
 *
 * GET → every account with its role and whether it can sign in.
 * Never returns password hashes.
 */

import logger from "@/lib/logger";
import { requireAdmin } from "@/lib/auth/require-admin";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { readAll } from "@/lib/supabase/read-all";
import { ok, serverError } from "@/lib/api/response";
import type { AdminUserRow } from "@/types/api";

export async function GET() {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;

  const { data, error } = await readAll((from, to) =>
    supabaseAdmin
      .from("users")
      .select("*")
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, to)
  );
  if (error) {
    logger.error("[admin/users] list error:", error.message);
    return serverError("Could not load accounts");
  }

  const users: AdminUserRow[] = (data ?? []).map((u) => ({
    id: u.id,
    email: u.email,
    full_name: u.full_name ?? null,
    role: u.role ?? "user",
    is_active: u.is_active !== false,
    created_at: u.created_at,
  }));
  return ok({ users, me: guard.admin.id });
}
