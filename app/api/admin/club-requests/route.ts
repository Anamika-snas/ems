/**
 * app/api/admin/club-requests/route.ts
 *
 * GET → { available, requests }  every request, newest first.
 */

import logger from "@/lib/logger";
import { requireAdmin } from "@/lib/auth/require-admin";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { isMissing } from "@/lib/auth/require-staff";
import { REQUEST_COLUMNS } from "@/lib/admin/club-requests";
import { ok, serverError } from "@/lib/api/response";

export async function GET() {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;
  const { data, error } = await supabaseAdmin
    .from("club_requests")
    .select(REQUEST_COLUMNS)
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) {
    if (isMissing(error.code)) return ok({ available: false, requests: [] });
    logger.error("[admin/club-requests]", error.message);
    return serverError("Could not load requests");
  }
  return ok({ available: true, requests: data ?? [] });
}
