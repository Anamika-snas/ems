/**
 * app/api/admin/audit/route.ts
 *
 * GET ?entity=&action=&actor=&entity_id=&from=&to=&before= → up to 500
 * audit log entries, newest first (who did what, when, and for changes
 * the old and new value in details.changes). The log is append-only: the
 * database refuses updates and deletes (operations migration).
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

export async function GET(req: Request) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;
  const url = new URL(req.url);
  const entity = url.searchParams.get("entity");
  const action = url.searchParams.get("action");
  const actor = url.searchParams.get("actor");
  const entityId = url.searchParams.get("entity_id");
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  const before = url.searchParams.get("before");

  let q = supabaseAdmin
    .from("audit_logs")
    .select(
      "id, actor_email, actor_role, action, entity, entity_id, details, created_at"
    )
    .order("created_at", { ascending: false })
    .limit(500);
  // Plain text filters only; no wildcards from the user reach the query.
  const clean = (v: string) => v.replace(/[%_\\,()]/g, "").slice(0, 80);
  if (entity) q = q.eq("entity", clean(entity));
  if (action) q = q.ilike("action", `${clean(action)}%`);
  if (actor) q = q.ilike("actor_email", `%${clean(actor)}%`);
  if (entityId && /^[0-9a-f-]{36}$/i.test(entityId))
    q = q.eq("entity_id", entityId);
  if (from && !Number.isNaN(Date.parse(from))) q = q.gte("created_at", from);
  if (to && !Number.isNaN(Date.parse(to))) q = q.lte("created_at", to);
  // "Load older": everything before the last entry the screen has.
  if (before && !Number.isNaN(Date.parse(before)))
    q = q.lt("created_at", before);

  const { data, error } = await q;
  if (error) {
    logger.error("[admin/audit] read error:", error.message);
    return serverError("Could not load the audit log");
  }
  return ok({ entries: (data ?? []) as AuditRow[] });
}
