"use client";

import { useMemo } from "react";
import { FitImg } from "@/components/student/FitImg";
import {
  eventCategory,
  eventCover,
  type DiscoverEvent,
} from "@/components/discover/types";

type Group = {
  name: string;
  count: number;
  cover: string;
  clubs: string[];
  next: string | null;
};

/** Events grouped by category, biggest first, each with a cover image. */
export function categoryGroups(events: DiscoverEvent[], now: number) {
  const map = new Map<string, Group>();
  events.forEach((e, i) => {
    const name = eventCategory(e);
    const g =
      map.get(name) ??
      ({
        name,
        count: 0,
        cover: eventCover(e, i, "1x1"),
        clubs: [],
        next: null,
      } satisfies Group);
    g.count += 1;
    if (e.club?.name && !g.clubs.includes(e.club.name))
      g.clubs.push(e.club.name);
    const t = e.start_datetime ? new Date(e.start_datetime).getTime() : NaN;
    if (t >= now && (!g.next || t < new Date(g.next).getTime()))
      g.next = e.start_datetime;
    map.set(name, g);
  });
  return [...map.values()].sort((a, b) => b.count - a.count);
}

function blurb(g: Group) {
  const next = g.next
    ? `Next on ${new Date(g.next).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
      })}.`
    : "No dates coming up.";
  const clubs = g.clubs.length
    ? ` By ${g.clubs.slice(0, 2).join(", ")}${g.clubs.length > 2 ? ` +${g.clubs.length - 2}` : ""}.`
    : "";
  return `${g.count} event${g.count === 1 ? "" : "s"}. ${next}${clubs}`;
}

/**
 * Square image cards, one per event category. Hover (or focus) blurs the
 * picture, lifts the card with a glow and reveals a short summary. Clicking
 * filters the list; clicking the active card clears the filter.
 */
export function FilterCards({
  events,
  now,
  active,
  onSelect,
  max = 6,
}: {
  events: DiscoverEvent[];
  now: number;
  active: string | null;
  onSelect: (name: string | null) => void;
  max?: number;
}) {
  const groups = useMemo(
    () => categoryGroups(events, now).slice(0, max),
    [events, now, max]
  );
  if (groups.length < 2) return null;

  return (
    <section aria-labelledby="fc-heading">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="fc-heading" className="text-lg font-semibold">
          Browse by type
        </h2>
        {active && (
          <button
            type="button"
            onClick={() => onSelect(null)}
            className="text-ui text-zinc-600 dark:text-zinc-400 transition-colors hover:text-black dark:hover:text-white"
          >
            Show all types
          </button>
        )}
      </div>
      <div className="fc-gallery mt-3">
        {groups.map((g, i) => (
          <button
            key={g.name}
            type="button"
            aria-pressed={active === g.name}
            onClick={() => onSelect(active === g.name ? null : g.name)}
            className="fc-card"
            style={{ animationDelay: `${i * 60}ms` }}
          >
            <FitImg src={g.cover} />
            <span className="fc-shade" aria-hidden />
            <span className="fc-body">
              <span className="fc-title">{g.name}</span>
              <span className="fc-text">{blurb(g)}</span>
            </span>
            <span className="fc-count" aria-hidden>
              {g.count}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
