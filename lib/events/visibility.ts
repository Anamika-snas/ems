/**
 * lib/events/visibility.ts
 *
 * When an event shows on the public website: it is approved, and its
 * go-live time (events.publish_at) is empty or already passed. Every public
 * query uses onlyLive() so the rule lives in one place.
 */

type Filterable<T> = {
  eq(column: string, value: string): T;
  or(filters: string): T;
};

/** PostgREST filter for "go-live time empty or passed"; pair with
 *  .eq("status", "approved"). */
export function liveFilter(now = new Date()) {
  return `publish_at.is.null,publish_at.lte.${now.toISOString()}`;
}

/** Adds "approved and live now" to a Supabase events query. */
export function onlyLive<T extends Filterable<T>>(query: T, now = new Date()): T {
  return query
    .eq("status", "approved")
    .or(liveFilter(now));
}

/** Same rule for one event row already loaded. */
export function isLive(
  event: { status?: string | null; publish_at?: string | null },
  now = new Date()
) {
  if (event.status !== "approved") return false;
  if (!event.publish_at) return true;
  return new Date(event.publish_at).getTime() <= now.getTime();
}

/** Approved, but its go-live time is still ahead. */
export function isScheduled(
  event: { status?: string | null; publish_at?: string | null },
  now = new Date()
) {
  return (
    event.status === "approved" &&
    !!event.publish_at &&
    new Date(event.publish_at).getTime() > now.getTime()
  );
}
