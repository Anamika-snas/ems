/**
 * app/api/admin/audit/route.ts
 *
 * GET → the latest 500 audit log entries (who did what, when).
 */

import logger from "@/lib/logger";
import { requireAdmin } from "@/lib/auth/require-admin";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { ok, serverError } from "@/lib/api/response";

export interface AuditRow {
  id: string;
  actor_email: string | null;
  actor_role: string | null;
  action: string;
  entity: string;
  entity_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export async function GET() {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;
  const { data, error } = await supabaseAdmin
    .from("audit_logs")
    .select(
      "id, actor_email, actor_role, action, entity, entity_id, details, created_at"
    )
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) {
    logger.error("[admin/audit] read error:", error.message);
    return serverError("Could not load the audit log");
  }
  return ok({ entries: (data ?? []) as AuditRow[] });
}
