export type EventCategory =
  "cultural" | "tech" | "sports" | "workshop" | "other";

/** Normalizes a free-text event type into one of the known badge categories. */
export function toEventCategory(value?: string | null): EventCategory {
  const v = (value ?? "").toLowerCase();
  if (v.includes("cultur")) return "cultural";
  if (v.includes("tech") || v.includes("hack")) return "tech";
  if (v.includes("sport")) return "sports";
  if (v.includes("workshop")) return "workshop";
  return "other";
}
