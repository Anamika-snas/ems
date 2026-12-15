/**
 * lib/events/cancellation.ts
 *
 * May a student cancel their registration (or leave their team) now?
 * The club sets the rule per event: cancelling on or off, and a last
 * moment. Without a last moment, cancelling ends when the event starts.
 * Someone already checked in can't cancel. Used by the server before it
 * cancels, and by the pages to show or hide the button.
 */

export type CancellationEvent = {
  status?: string | null;
  allow_cancellation?: boolean | null;
  cancellation_closes_at?: string | null;
  start_datetime?: string | null;
};

export type CancellationRule = {
  ok: boolean;
  /** Why not (ok = false). */
  reason: string | null;
  /** Last moment to cancel, when there is one. */
  until: string | null;
};

export function cancellationRule(
  e: CancellationEvent,
  checkedIn = false,
  now = Date.now()
): CancellationRule {
  const no = (reason: string): CancellationRule => ({
    ok: false,
    reason,
    until: null,
  });
  if (checkedIn) return no("You've already checked in to this event.");
  if (e.allow_cancellation === false)
    return no(
      "The organizers don't allow cancelling. Contact them if you can't attend."
    );
  const start = e.start_datetime ? Date.parse(e.start_datetime) : null;
  const set = e.cancellation_closes_at
    ? Date.parse(e.cancellation_closes_at)
    : null;
  // Never later than the start, whatever was typed.
  const until =
    set !== null && start !== null ? Math.min(set, start) : (set ?? start);
  if (until !== null && until <= now)
    return no(
      until === start
        ? "The event has started, so you can't cancel now."
        : "The time to cancel has passed."
    );
  return {
    ok: true,
    reason: null,
    until: until === null ? null : new Date(until).toISOString(),
  };
}
