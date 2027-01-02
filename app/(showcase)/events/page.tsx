"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CalendarPlus, Search, SlidersHorizontal, X } from "lucide-react";
import { EmptyCard } from "@/components/shell/Page";
import { HeroBanner } from "@/components/discover/HeroBanner";
import { DiscoverEventCard } from "@/components/discover/DiscoverEventCard";
import { FilterCards } from "@/components/discover/FilterCards";
import {
  ErrorState,
  EventGridSkeleton,
} from "@/components/discover/LoadStates";
import { useSessionState } from "@/lib/session-state";
import { useApi } from "@/components/admin/kit";
import type { ExploreEvent } from "@/types/api";
import {
  filterEvents,
  NO_FILTERS,
  type ExploreFilters,
} from "@/lib/student/filter-events";
import {
  eventBlurb,
  eventCategory,
  eventCover,
  eventLocation,
  formatEventDate,
  type DiscoverEvent,
} from "@/components/discover/types";

const PAGE_SIZE = 24;
const WHEN = [
  ["upcoming", "Upcoming"],
  ["today", "Today"],
  ["week", "Next 7 days"],
  ["month", "Next 30 days"],
  ["past", "Past"],
  ["any", "Any date"],
] as const;

/** [value, label] pairs of one field, in name order. */
function options(
  events: ExploreEvent[],
  value: (e: ExploreEvent) => string | null,
  label: (e: ExploreEvent) => string | null | undefined
) {
  const m = new Map<string, string>();
  for (const e of events) {
    const v = value(e);
    const l = label(e);
    if (v && l) m.set(v, l);
  }
  return [...m].sort((a, b) => a[1].localeCompare(b[1]));
}

/** One list per address: a new search from the top bar starts fresh. */
function EventsView() {
  const at = useSearchParams().toString();
  return <EventsList key={at} at={at} />;
}

function EventsList({ at }: { at: string }) {
  const params = useSearchParams();
  const q = (params.get("q") ?? "").trim();
  const when = params.get("when");
  const api = useApi<{ events: ExploreEvent[] }>("/api/events/explore");
  const events = useMemo(() => api.data?.events ?? [], [api.data]);
  const status = api.data ? "ready" : api.error ? "error" : "loading";
  const loaded = status === "ready";
  // Kept while the tab is open, so Back from an event finds the same list.
  const [f, setF] = useSessionState<ExploreFilters>(`events:filters:${at}`, {
    ...NO_FILTERS,
    q,
    // A search looks through every event, past ones included.
    when: WHEN.some(([v]) => v === when) ? when! : q ? "any" : "upcoming",
  });
  const [type, setType] = useSessionState<string | null>(
    `events:type:${at}`,
    null
  );
  const [shown, setShown] = useSessionState(`events:shown:${at}`, PAGE_SIZE);
  // Phones: the less used filters stay behind a button.
  const [more, setMore] = useState(false);
  const [heroIndex, setHeroIndex] = useState(0);
  const [now] = useState(() => Date.now());
  const set = (change: Partial<ExploreFilters>) => {
    setF((cur) => ({ ...cur, ...change }));
    setShown(PAGE_SIZE);
  };

  const isUpcoming = (e: DiscoverEvent) =>
    !!e.start_datetime && new Date(e.start_datetime).getTime() >= now;

  const visible = useMemo(
    () =>
      filterEvents(events, f, now).filter(
        (e) => !type || eventCategory(e) === type
      ),
    [events, f, now, type]
  );
  const selects = useMemo(
    () => [
      {
        key: "category" as const,
        label: "Category",
        any: "All categories",
        opts: options(events, (e) => e.category, eventCategory),
      },
      {
        key: "club" as const,
        label: "Club",
        any: "All clubs",
        opts: options(
          events,
          (e) => e.club_id,
          (e) => e.club?.name
        ),
      },
      {
        key: "department" as const,
        label: "Department",
        any: "All departments",
        opts: options(
          events,
          (e) => e.department_id,
          (e) => e.department
        ),
      },
      {
        key: "mode" as const,
        label: "Mode",
        any: "Any mode",
        opts: [
          ["in_person", "In person"],
          ["online", "Online"],
          ["hybrid", "Hybrid"],
        ] as [string, string][],
      },
    ],
    [events]
  );
  const picked = selects.filter((s) => f[s.key]).length;
  const filtered =
    !!type ||
    (Object.keys(NO_FILTERS) as (keyof ExploreFilters)[]).some(
      (k) => k !== "sort" && f[k] !== NO_FILTERS[k]
    );

  // Hero cycles through what's coming up next (or the latest if nothing is).
  const spotlight = useMemo(() => {
    const upcoming = events.filter(isUpcoming);
    return (upcoming.length ? upcoming : [...events].reverse()).slice(0, 5);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events]);
  const hero = spotlight.length
    ? spotlight[heroIndex % spotlight.length]
    : null;
  const step = (d: number) =>
    setHeroIndex((i) =>
      spotlight.length ? (i + d + spotlight.length) % spotlight.length : 0
    );

  return (
    <div className="flex flex-col gap-6">
      {hero ? (
        <HeroBanner
          titleAs="h1"
          image={eventCover(hero, heroIndex, "21:9")}
          phoneImage={eventCover(hero, heroIndex, "1x1")}
          eyebrow={isUpcoming(hero) ? "Coming up next" : "Latest event"}
          tags={[eventCategory(hero), formatEventDate(hero.start_datetime)]}
          title={hero.name}
          description={
            eventBlurb(hero) ||
            `${hero.club?.name ?? "EMS"} · ${eventLocation(hero) || "Venue TBA"}`
          }
          primary={{ label: "View event", href: `/events/${hero.id}` }}
          secondary={{
            label: "Calendar",
            href: "/calendar",
            icon: (
              <CalendarPlus
                className="size-3.5"
                strokeWidth={1.8}
                aria-hidden
              />
            ),
          }}
          onPrev={spotlight.length > 1 ? () => step(-1) : undefined}
          onNext={spotlight.length > 1 ? () => step(1) : undefined}
        />
      ) : status === "loading" ? (
        // Same size as the banner and type cards, so nothing jumps on load.
        <div>
          <h1 className="sr-only">Events</h1>
          <div
            aria-hidden
            className="og-skel aspect-square rounded-2xl min-[641px]:aspect-[21/9] xl:aspect-[31/9]"
          />
          <div
            aria-hidden
            className="mt-6 flex gap-4 overflow-hidden pt-[30px]"
          >
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="og-skel aspect-square min-w-[170px] max-w-[300px] flex-1"
              />
            ))}
          </div>
        </div>
      ) : (
        <header>
          <h1 className="text-2xl leading-tight font-semibold tracking-[-0.02em] sm:text-[28px]">
            Events
          </h1>
          <p className="mt-1.5 text-sm text-[var(--og-muted)]">
            Workshops, challenges, summits and showcases across campus.
          </p>
        </header>
      )}

      {loaded && (
        <FilterCards
          events={events}
          now={now}
          active={type}
          onSelect={(t) => {
            setType(t);
            setShown(PAGE_SIZE);
          }}
        />
      )}

      <section>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">
            {f.q.trim()
              ? `Results for “${f.q.trim()}”`
              : type
                ? `${type} events`
                : "Explore events"}
          </h2>
          {loaded && (
            <span className="dz-chip" role="status">
              {visible.length} event{visible.length === 1 ? "" : "s"}
            </span>
          )}
        </div>

        <div
          role="search"
          aria-label="Filter events"
          className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center"
        >
          <label className="relative col-span-2 sm:w-64">
            <span className="sr-only">Search events</span>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint"
              aria-hidden
            />
            <input
              type="search"
              value={f.q}
              onChange={(e) => set({ q: e.target.value })}
              placeholder="Name, club or venue"
              className="og-input h-10 !pl-9"
            />
          </label>
          <label>
            <span className="sr-only">Date</span>
            <select
              value={f.when}
              onChange={(e) => set({ when: e.target.value })}
              className="og-input h-10 sm:w-auto"
            >
              {WHEN.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="og-ghost justify-center sm:hidden"
            aria-expanded={more}
            onClick={() => setMore(!more)}
          >
            <SlidersHorizontal className="size-4" aria-hidden />
            Filters
            {picked > 0 && ` (${picked})`}
          </button>
          {selects.map((s) => (
            <label key={s.key} className={more ? undefined : "max-sm:hidden"}>
              <span className="sr-only">{s.label}</span>
              <select
                value={f[s.key]}
                onChange={(e) => set({ [s.key]: e.target.value })}
                className="og-input h-10 sm:w-auto sm:max-w-44"
              >
                <option value="">{s.any}</option>
                {s.opts.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <label>
            <span className="sr-only">Sort by</span>
            <select
              value={f.sort}
              onChange={(e) =>
                set({ sort: e.target.value as ExploreFilters["sort"] })
              }
              className="og-input h-10 sm:w-auto"
            >
              <option value="upcoming">Soonest first</option>
              <option value="newest">Newest first</option>
              <option value="popular">Most popular</option>
            </select>
          </label>
          <label className="flex h-10 items-center gap-2 px-1 text-sm leading-tight max-sm:h-11">
            <input
              type="checkbox"
              checked={f.openOnly}
              onChange={(e) => set({ openOnly: e.target.checked })}
              className="size-4"
            />
            Open for registration
          </label>
          {filtered && (
            <button
              type="button"
              onClick={() => {
                setType(null);
                set({ ...NO_FILTERS, sort: f.sort });
              }}
              className="flex h-10 items-center gap-1 px-2 text-sm max-sm:h-11 text-zinc-700 dark:text-zinc-300 hover:text-black dark:hover:text-white"
            >
              <X className="size-3.5" aria-hidden />
              Clear filters
            </button>
          )}
        </div>

        {status === "loading" ? (
          <div className="mt-3">
            <EventGridSkeleton count={8} />
          </div>
        ) : status === "error" ? (
          <ErrorState
            className="mt-3"
            title="Events didn't load"
            message={api.error ?? "Try again."}
            onRetry={api.reload}
          />
        ) : events.length === 0 ? (
          <div className="mt-3">
            <EmptyCard
              Icon={CalendarPlus}
              title="No events yet"
              text="New events show here as clubs publish them."
              action={
                <Link href="/clubs" className="og-btn">
                  Browse clubs
                </Link>
              }
            />
          </div>
        ) : visible.length === 0 ? (
          <p className="dz-panel mt-3 p-6 text-ui text-zinc-600 dark:text-zinc-400">
            No events match. Try another filter or search.
          </p>
        ) : (
          <>
            <div
              className={`mt-3 grid grid-cols-1 gap-4 ${visible.length > 1 ? "lg:grid-cols-2" : ""}`}
            >
              {visible.slice(0, shown).map((e, i) => (
                <DiscoverEventCard
                  key={e.id}
                  event={e}
                  index={i}
                  now={now}
                  wide={visible.length === 1}
                  registration={e}
                />
              ))}
            </div>
            {visible.length > shown && (
              <div className="mt-5 text-center">
                <button
                  type="button"
                  className="dz-btn dz-btn--ghost"
                  onClick={() => setShown(shown + PAGE_SIZE)}
                >
                  Show more ({visible.length - shown} left)
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}

export default function EventsPage() {
  // useSearchParams needs a Suspense boundary for static rendering.
  return (
    <Suspense>
      <EventsView />
    </Suspense>
  );
}
