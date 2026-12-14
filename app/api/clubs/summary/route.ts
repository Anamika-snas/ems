/**
 * app/api/clubs/summary/route.ts
 *
 * GET → per-club counts for the public club directory:
 *       { clubs: { [clubId]: { members, upcoming } } }
 * Counts only; members is null until club membership is set up.
 */

import logger from "@/lib/logger";
import { directoryStats } from "@/lib/clubs/stats";
import { ok, serverError } from "@/lib/api/response";

export async function GET() {
  try {
    return ok({ clubs: await directoryStats() });
  } catch (e) {
    logger.error("[clubs/summary]", e instanceof Error ? e.message : e);
    return serverError("Could not load club numbers");
  }
}
