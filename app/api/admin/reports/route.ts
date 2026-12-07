/**
 * app/api/admin/reports/route.ts
 *
 * GET ?from=YYYY-MM-DD&to=YYYY-MM-DD → the college report for that period
 * (admin only): approved events that started in the period, with their
 * registrations, attendance and winners, by branch, year and club.
 * Dates are college (IST) days, both ends included.
 */

import logger from "@/lib/logger";
import { requireAdmin } from "@/lib/auth/require-admin";
import { loadReport, reportQuerySchema } from "@/lib/reports/load-report";
import { badRequest, ok, serverError } from "@/lib/api/response";

export async function GET(req: Request) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;

  const url = new URL(req.url);
  const q = reportQuerySchema.safeParse({
    from: url.searchParams.get("from") ?? "",
    to: url.searchParams.get("to") ?? "",
  });
  if (!q.success) return badRequest(q.error.issues[0]?.message ?? "Bad dates");
  const { from, to } = q.data;

  try {
    return ok({ from, to, report: await loadReport(from, to) });
  } catch (e) {
    logger.error(
      "[admin/reports] load error:",
      e instanceof Error ? e.message : e
    );
    return serverError("Could not build the report");
  }
}
