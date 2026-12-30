/**
 * lib/audit/log.ts  (server only)
 *
 * Who did what: one row in audit_logs per important change (approvals,
 * event, club, account, department, category and announcement changes).
 * Never blocks the action it records: a failed write is only logged.
 */

import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";

export type AuditEntry = {
  actor: { id: string; email: string; role?: string };
  action: string;
  entity: string;
  entityId?: string | null;
  details?: Record<string, unknown>;
};

export async function audit(e: AuditEntry) {
  try {
    const { error } = await supabaseAdmin.from("audit_logs").insert({
      actor_id: e.actor.id,
      actor_email: e.actor.email,
      actor_role: e.actor.role ?? "admin",
      action: e.action,
      entity: e.entity,
      entity_id: e.entityId ?? null,
      details: e.details ?? {},
    });
    if (error) logger.warn("[audit] not recorded:", error.message);
  } catch (err) {
    logger.warn("[audit] not recorded:", err);
  }
}
