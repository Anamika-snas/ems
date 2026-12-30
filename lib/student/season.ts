/**
 * lib/student/season.ts
 *
 * Which season the student pages show, by the calendar in India (the campus
 * clock), so every visitor sees the same season whatever their device's time
 * zone is. Pure and deterministic: pass a date in, get a season out.
 *
 *   March - May        spring
 *   June - August      summer
 *   September - November  autumn
 *   December - February   winter
 */

export const SEASONS = ["spring", "summer", "autumn", "winter"] as const;
export type Season = (typeof SEASONS)[number];

export const SEASON_TIME_ZONE = "Asia/Kolkata";

/** The 1-based month (1 = January) of `date` on the Indian calendar. */
export function monthInIndia(date: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: SEASON_TIME_ZONE,
    month: "numeric",
  }).formatToParts(date);
  const month = Number(parts.find((p) => p.type === "month")?.value);
  return Number.isInteger(month) && month >= 1 && month <= 12 ? month : 1;
}

/** The season for a 1-based month (1 = January). */
export function seasonOfMonth(month: number): Season {
  if (month >= 3 && month <= 5) return "spring";
  if (month >= 6 && month <= 8) return "summer";
  if (month >= 9 && month <= 11) return "autumn";
  return "winter";
}

/** The season right now (or at `date`) in India. */
export function seasonOf(date: Date = new Date()): Season {
  return seasonOfMonth(monthInIndia(date));
}
