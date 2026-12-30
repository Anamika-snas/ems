/**
 * app/api/oversight/monitor/route.ts
 *
 * GET → college-wide (admin) or own-clubs (faculty) live numbers:
 *   totals: events, ongoing, upcoming, pending, registrations, attendance,
 *           seats left across upcoming + ongoing events
 *   today:  events that start, run or end today (IST)
 *   ongoing, upcoming (next 14 days), pending (waiting for review)
 * Read only. The screen refreshes it every 15 seconds.
 */

import logger from "@/lib/logger";
import { requireStaff } from "@/lib/auth/require-staff";
import { loadEvents } from "@/lib/admin/oversight";
import type { OversightEvent } from "@/types/api";
import { ok, serverError } from "@/lib/api/response";

const LIVE: string[] = ["ongoing"];
const UPCOMING: string[] = [
  "approved",
  "published",
  "registration_open",
  "registration_closed",
];

/** YYYY-MM-DD in India. */
const istDay = (ms: number) =>
  new Date(ms + 5.5 * 3600_000).toISOString().slice(0, 10);

export async function GET() {
  const guard = await requireStaff();
  if (guard.error) return guard.error;

  const { events, error } = await loadEvents(guard.staff);
  if (error) {
    logger.error("[oversight/monitor]", error);
    return serverError("Could not load events");
  }
  const now = Date.now();
  const today = istDay(now);
  const in14 = now + 14 * 864e5;
  const start = (e: OversightEvent) =>
    e.start_datetime ? new Date(e.start_datetime).getTime() : NaN;
  const end = (e: OversightEvent) =>
    e.end_datetime ? new Date(e.end_datetime).getTime() : start(e);

  const ongoing = events.filter((e) => LIVE.includes(e.stage));
  const upcoming = events.filter(
    (e) => UPCOMING.includes(e.stage) && start(e) > now && start(e) <= in14
  );
  const pending = events.filter(
    (e) => e.stage === "submitted" || e.stage === "under_review"
  );
  const todayList = events.filter((e) => {
    if (e.status !== "approved" && e.status !== "cancelled") return false;
    const s = start(e);
    if (!Number.isFinite(s)) return false;
    return istDay(s) <= today && istDay(end(e)) >= today;
  });
  const open = events.filter(
    (e) => LIVE.includes(e.stage) || UPCOMING.includes(e.stage)
  );
  const real = events.filter((e) => e.status === "approved");

  return ok({
    generated_at: new Date(now).toISOString(),
    totals: {
      events: real.length,
      ongoing: ongoing.length,
      upcoming: events.filter(
        (e) => UPCOMING.includes(e.stage) && start(e) > now
      ).length,
      pending: pending.length,
      registrations: real.reduce((s, e) => s + e.registrations, 0),
      confirmed: real.reduce((s, e) => s + e.confirmed, 0),
      attendance: real.reduce((s, e) => s + e.attended, 0),
      seats_left: open.reduce((s, e) => s + (e.seats_left ?? 0), 0),
      seats_unknown: open.filter((e) => e.seats_left === null).length,
      today: todayList.length,
    },
    today: todayList,
    ongoing,
    upcoming,
    pending,
  });
}
