/**
 * lib/clubs/overview.ts
 *
 * Turns a club's own event, registration and ticket rows into the numbers on
 * its dashboard. Pure, so every widget counts from the same rows. Days are
 * calendar days in India.
 */

import { isLive } from "@/lib/events/visibility";

export type EventRow = {
  id: string;
  name: string | null;
  status: string;
  publish_at: string | null;
  start_datetime: string | null;
  end_datetime: string | null;
  updated_at: string | null;
  venue: string | null;
  estimated_participants: number | null;
};
export type RegistrationRow = {
  event_id: string;
  registration_date: string | null;
  registration_status: string;
  pass_type: string | null;
};
export type TicketRow = {
  event_id: string;
  available_quantity: number | null;
};

export type ClubOverview = {
  events: {
    total: number;
    upcoming: number;
    ongoing: number;
    completed: number;
    pending: number;
    drafts: number;
    rejected: number;
    /** Approved, but the go-live time is still ahead. */
    scheduled: number;
  };
  registrations: { total: number; confirmed: number; waitlist: number };
  /** The event running now, or else the next to start. */
  next: {
    id: string;
    name: string;
    start: string;
    end: string | null;
    venue: string | null;
    ongoing: boolean;
    /** Seats held (not rejected, not waitlisted). */
    held: number;
    /** Null when no seat limit is set. */
    capacity: number | null;
  } | null;
  /** Registrations received per day, oldest first, ending today. */
  trend: { day: string; count: number }[];
  /** Events with the most registrations received. */
  top: { id: string; name: string; count: number }[];
  /** Every event with a date, for the calendar. */
  dates: { id: string; name: string; start: string; end: string | null }[];
};

export const TREND_DAYS = 30;
const DAY = 86_400_000;

const istDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
/** YYYY-MM-DD in India. */
export const dayKey = (d: string | number | Date) => istDay.format(new Date(d));

/** How many of these times fall on each of the last 30 days, ending today. */
export function trendOf(times: (string | null)[], now = Date.now()) {
  const perDay = new Map<string, number>();
  for (const t of times)
    if (t) perDay.set(dayKey(t), (perDay.get(dayKey(t)) ?? 0) + 1);
  return Array.from({ length: TREND_DAYS }, (_, i) => {
    const day = dayKey(now - (TREND_DAYS - 1 - i) * DAY);
    return { day, count: perDay.get(day) ?? 0 };
  });
}

export function buildOverview(
  events: EventRow[],
  regs: RegistrationRow[],
  tickets: TicketRow[],
  now = Date.now()
): ClubOverview {
  const nameOf = (e: EventRow) => e.name || "Untitled event";
  const ev: ClubOverview["events"] = {
    total: events.length,
    upcoming: 0,
    ongoing: 0,
    completed: 0,
    pending: 0,
    drafts: 0,
    rejected: 0,
    scheduled: 0,
  };

  let next: { e: EventRow; start: number; ongoing: boolean } | null = null;
  for (const e of events) {
    if (e.status === "pending_approval" || e.status === "under_review")
      ev.pending++;
    else if (e.status === "draft") ev.drafts++;
    else if (e.status === "rejected") ev.rejected++;
    else if (isLive(e, new Date(now))) {
      const start = e.start_datetime ? Date.parse(e.start_datetime) : null;
      const end = e.end_datetime ? Date.parse(e.end_datetime) : start;
      if (start !== null && end !== null && end < now) {
        ev.completed++;
        continue;
      }
      const ongoing = start !== null && start <= now;
      ev[ongoing ? "ongoing" : "upcoming"]++;
      if (start !== null && (!next || start < next.start))
        next = { e, start, ongoing };
    } else if (e.status === "approved") ev.scheduled++;
  }

  const total = new Map<string, number>();
  const held = new Map<string, number>();
  const add = (m: Map<string, number>, k: string, n = 1) =>
    m.set(k, (m.get(k) ?? 0) + n);
  const registrations = { total: regs.length, confirmed: 0, waitlist: 0 };
  for (const r of regs) {
    const waiting = r.pass_type === "waitlist";
    if (waiting) registrations.waitlist++;
    else if (r.registration_status === "approved") registrations.confirmed++;
    if (!waiting && r.registration_status !== "rejected") add(held, r.event_id);
    add(total, r.event_id);
  }

  // Ticket quantities set the limit; without any, the expected headcount.
  const seats = new Map<string, number>();
  for (const t of tickets) {
    const n = Number(t.available_quantity);
    if (n > 0) add(seats, t.event_id, n);
  }

  return {
    events: ev,
    registrations,
    next: next && {
      id: next.e.id,
      name: nameOf(next.e),
      start: next.e.start_datetime!,
      end: next.e.end_datetime,
      venue: next.e.venue,
      ongoing: next.ongoing,
      held: held.get(next.e.id) ?? 0,
      capacity:
        seats.get(next.e.id) ??
        (Number(next.e.estimated_participants) > 0
          ? Number(next.e.estimated_participants)
          : null),
    },
    trend: trendOf(
      regs.map((r) => r.registration_date),
      now
    ),
    top: events
      .map((e) => ({
        id: e.id,
        name: nameOf(e),
        count: total.get(e.id) ?? 0,
      }))
      .filter((e) => e.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 5),
    dates: events
      .filter((e) => e.start_datetime)
      .map((e) => ({
        id: e.id,
        name: nameOf(e),
        start: e.start_datetime!,
        end: e.end_datetime,
      })),
  };
}
