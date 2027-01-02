/**
 * app/api/club/reports/route.ts
 *
 * GET ?from=YYYY-MM-DD&to=YYYY-MM-DD → the same report as the admin's, but
 * only for the signed-in club's own events. The club id comes from the
 * session, never from the request.
 */

import logger from "@/lib/logger";
import { getActor } from "@/lib/auth/actor";
import { loadReport, reportQuerySchema } from "@/lib/reports/load-report";
import {
  badRequest,
  forbidden,
  ok,
  serverError,
  SIGNED_OUT,
  unauthorized,
} from "@/lib/api/response";

export async function GET(req: Request) {
  const actor = await getActor();
  if (!actor) return unauthorized(SIGNED_OUT);
  if (actor.role !== "club") return forbidden("Only clubs see club reports");

  const url = new URL(req.url);
  const q = reportQuerySchema.safeParse({
    from: url.searchParams.get("from") ?? "",
    to: url.searchParams.get("to") ?? "",
  });
  if (!q.success) return badRequest(q.error.issues[0]?.message ?? "Bad dates");
  const { from, to } = q.data;

  try {
    return ok({ from, to, report: await loadReport(from, to, actor.id) });
  } catch (e) {
    logger.error(
      "[club/reports] load error:",
      e instanceof Error ? e.message : e
    );
    return serverError("Could not build the report");
  }
}
