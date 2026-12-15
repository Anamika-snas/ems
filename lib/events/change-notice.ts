/**
 * lib/events/change-notice.ts
 *
 * What changed about an event that its registered students must know:
 * the venue or the times. Pure, so every route that edits events words it
 * the same way.
 */

export type KeyDetails = {
  venue?: string | null;
  start_datetime?: string | null;
  end_datetime?: string | null;
};

export const KEY_DETAILS = ["venue", "start_datetime", "end_datetime"] as const;

const fmt = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });

const sameTime = (a?: string | null, b?: string | null) =>
  (a ? Date.parse(a) : 0) === (b ? Date.parse(b) : 0);

export const keyDetails = (e: KeyDetails): KeyDetails => ({
  venue: e.venue ?? null,
  start_datetime: e.start_datetime ?? null,
  end_datetime: e.end_datetime ?? null,
});

/** One sentence per change; empty when nothing students care about moved. */
export function detailChanges(before: KeyDetails, after: KeyDetails) {
  const out: string[] = [];
  const venue = (after.venue ?? "").trim();
  if ((before.venue ?? "").trim() !== venue)
    out.push(venue ? `New venue: ${venue}.` : "The venue is to be announced.");
  if (!sameTime(before.start_datetime, after.start_datetime))
    out.push(
      after.start_datetime
        ? `Now starts ${fmt(after.start_datetime)}.`
        : "The start time is to be announced."
    );
  if (!sameTime(before.end_datetime, after.end_datetime) && after.end_datetime)
    out.push(`Now ends ${fmt(after.end_datetime)}.`);
  return out;
}

/** Stable text for the dedupe key of one set of details. */
export const detailsKey = (d: KeyDetails) =>
  [d.venue?.trim() ?? "", d.start_datetime, d.end_datetime]
    .map((v, i) => (i ? (v ? Date.parse(v) : 0) : v))
    .join("|")
    .slice(0, 200);
