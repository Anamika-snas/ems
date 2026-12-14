/**
 * app/api/oversight/events/route.ts
 *
 * GET ?from=ISO&to=ISO → { events, clashes, bookingClashes }
 * Every event the caller may oversee (admin: all; faculty: their clubs),
 * with registration / attendance counts and timetable clashes:
 *   venue      same venue, overlapping times
 *   duplicate  same name at the same start (double submission)
 *   bookings   pending/approved bookings of one resource that overlap
 *              (admin only; null before the operations migration)
 */

import logger from "@/lib/logger";
import { requireStaff } from "@/lib/auth/require-staff";
import {
  bookingClashes,
  eventClashes,
  loadEvents,
} from "@/lib/admin/oversight";
import { badRequest, ok, serverError } from "@/lib/api/response";

const isIso = (v: string | null) => !v || !Number.isNaN(Date.parse(v));

export async function GET(req: Request) {
  const guard = await requireStaff();
  if (guard.error) return guard.error;
  const url = new URL(req.url);
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  if (!isIso(from) || !isIso(to)) return badRequest("Invalid date range");
  const range = { from: from ?? undefined, to: to ?? undefined };

  const { events, error } = await loadEvents(guard.staff, range);
  if (error) {
    logger.error("[oversight/events]", error);
    return serverError("Could not load events");
  }
  return ok({
    events,
    clashes: eventClashes(events),
    bookingClashes: guard.staff.isAdmin ? await bookingClashes(range) : null,
  });
}
