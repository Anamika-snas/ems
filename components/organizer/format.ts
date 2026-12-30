export type EventPhase = "live" | "upcoming" | "past";

/** Live while running, upcoming before start, past after end. */
export function eventPhase(
  start: string | null | undefined,
  end: string | null | undefined,
  now = Date.now()
): EventPhase {
  const s = start ? new Date(start).getTime() : NaN;
  const e = end ? new Date(end).getTime() : s;
  if (!Number.isNaN(e) && e < now) return "past";
  if (!Number.isNaN(s) && s > now) return "upcoming";
  return "live";
}

export const PHASE_LABEL: Record<EventPhase, string> = {
  live: "Live",
  upcoming: "Upcoming",
  past: "Past",
};

const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});
export const formatINR = (n: number) => inr.format(Number.isFinite(n) ? n : 0);

const dayMonth = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
});

/** "28–30 Nov", "2 Apr", "30 Nov – 2 Dec"; adds the year unless it is this
 *  year ("12–27 Dec 2027"). */
export function shortRange(
  start: string | null | undefined,
  end: string | null | undefined,
  now = new Date()
) {
  if (!start) return "Date TBA";
  const s = new Date(start);
  const e = end ? new Date(end) : s;
  const sameYear = s.getFullYear() === e.getFullYear();
  const year = (d: Date) =>
    sameYear && d.getFullYear() === now.getFullYear()
      ? ""
      : ` ${d.getFullYear()}`;
  const last = `${dayMonth.format(e)}${year(e)}`;
  if (s.toDateString() === e.toDateString()) return last;
  if (s.getMonth() === e.getMonth() && sameYear)
    return `${s.getDate()}–${last}`;
  return `${dayMonth.format(s)}${sameYear ? "" : year(s)} – ${last}`;
}

const stamp = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
  day: "numeric",
  month: "short",
  year: "numeric",
});
/** "11:05 pm, 5 Sep 2025" */
export const formatStamp = (iso: string) => stamp.format(new Date(iso));

/** Stable pair of hues from a string, for typographic posters. */
export function posterHues(seed: string): [string, string] {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  const a = Math.abs(h) % 360;
  return [`hsl(${a} 85% 58% / 0.85)`, `hsl(${(a + 70) % 360} 80% 45% / 0.8)`];
}

/** Best banner for a card: wide first, square last. */
export function pickBanner(banners: Record<string, string> | null | undefined) {
  if (!banners) return null;
  return banners["16:9"] || banners["21:9"] || banners["1x1"] || null;
}
