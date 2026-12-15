/**
 * lib/student/filter-events.ts
 *
 * The explore page's filters and sorting, kept apart from the page so they
 * can be tested. `type` import only: no server code reaches the browser.
 */

import type { ExploreEvent } from "@/lib/student/explore";

export type ExploreFilters = {
  q: string;
  category: string;
  club: string;
  department: string;
  mode: string;
  /** any | today | week | month | past | upcoming */
  when: string;
  openOnly: boolean;
  sort: "upcoming" | "newest" | "popular";
};

export const NO_FILTERS: ExploreFilters = {
  q: "",
  category: "",
  club: "",
  department: "",
  mode: "",
  when: "upcoming",
  openOnly: false,
  sort: "upcoming",
};

const DAY = 86_400_000;
const start = (e: ExploreEvent) =>
  e.start_datetime ? Date.parse(e.start_datetime) : 0;
const end = (e: ExploreEvent) =>
  e.end_datetime ? Date.parse(e.end_datetime) : start(e);

function inWindow(e: ExploreEvent, when: string, now: number) {
  if (when === "past") return end(e) < now;
  if (when === "upcoming") return end(e) >= now;
  if (when === "any" || !when) return true;
  const midnight = new Date(now);
  midnight.setHours(0, 0, 0, 0);
  const from = midnight.getTime();
  const to = from + DAY * (when === "today" ? 1 : when === "week" ? 7 : 30);
  // Running events count on every day they cover.
  return end(e) >= now && start(e) < to;
}

export function filterEvents(
  events: ExploreEvent[],
  f: ExploreFilters,
  now = Date.now()
) {
  const q = f.q.trim().toLowerCase();
  const list = events.filter(
    (e) =>
      inWindow(e, f.when, now) &&
      (!f.category || e.category === f.category) &&
      (!f.club || e.club_id === f.club) &&
      (!f.department || e.department_id === f.department) &&
      (!f.mode || e.mode === f.mode) &&
      (!f.openOnly || e.can_register) &&
      (!q ||
        [e.name, e.description, e.club?.name, e.theme, e.venue].some((v) =>
          v?.toLowerCase().includes(q)
        ))
  );
  const past = (e: ExploreEvent) => end(e) < now;
  return list.sort((a, b) => {
    if (f.sort === "popular")
      return b.registrations - a.registrations || start(a) - start(b);
    if (f.sort === "newest") return start(b) - start(a);
    // Upcoming: what is next first, then past events, latest first.
    if (past(a) !== past(b)) return past(a) ? 1 : -1;
    return past(a) ? start(b) - start(a) : start(a) - start(b);
  });
}
