"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CalendarClock, CalendarPlus, Search, Users } from "lucide-react";
import { clubHref, clubLogo } from "@/components/discover/types";
import { ErrorState } from "@/components/discover/LoadStates";
import { Masonry } from "@/components/shell/Masonry";
import { clubGradient, clubHue } from "@/lib/clubs/cover";
import { MyClubs } from "@/components/clubs/MyClubs";
import { ClubsNetworkBackground } from "@/components/clubs/ClubsNetworkBackground";
import { SafeImg } from "@/components/student/SafeImg";
import {
  friendlyError,
  useClubs,
  type ClubRow,
} from "@/components/discover/useEvents";
import {
  CLUB_CATEGORIES,
  normalizeClubPage,
  type ClubPageSettings,
} from "@/lib/clubs/page-settings";
import { useSessionState } from "@/lib/session-state";

type Stats = { members: number | null; upcoming: number; last: string | null };
type Club = ClubRow & {
  settings: ClubPageSettings;
  category: string;
  stats: Stats | null;
  /** Upcoming event, or one in the last 180 days. Null until counts load. */
  active: boolean | null;
};

const ACTIVE_WINDOW_MS = 180 * 24 * 60 * 60 * 1000;
const SORTS = [
  { value: "az", label: "Name A–Z" },
  { value: "za", label: "Name Z–A" },
  { value: "members", label: "Most members" },
  { value: "upcoming", label: "Most upcoming events" },
] as const;
type Sort = (typeof SORTS)[number]["value"];
type Activity = "all" | "active" | "inactive";

/** Per-club counts from /api/clubs/summary; null while loading or failed. */
function useDirectoryStats() {
  const [stats, setStats] = useSessionState<Record<string, Stats> | null>(
    "clubs:summary",
    null
  );
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/clubs/summary")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("summary"))))
      .then((j) => {
        if (!cancelled) setStats(j.data?.clubs ?? {});
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [setStats]);
  return { stats, failed: failed && !stats };
}

/** A club keeps its height, so the wall does not jump when filtered. */
const COVER_HEIGHTS = ["h-24", "h-24 sm:h-40", "h-24 sm:h-32", "h-24 sm:h-52"];

function ClubCard({ club }: { club: Club }) {
  const logo = club.avatar_url || clubLogo(club.name);
  const cover = club.settings.cover_url || club.settings.gallery[0]?.url || "";
  const blurb = club.settings.tagline || club.about;
  const s = club.stats;
  return (
    <article className="dz-card group relative flex flex-col overflow-hidden">
      <div
        className={`relative overflow-hidden bg-[var(--dz-surface-2)] ${COVER_HEIGHTS[clubHue(club.name) % COVER_HEIGHTS.length]}`}
      >
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={cover}
            alt=""
            className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          />
        ) : (
          <div
            aria-hidden
            className="size-full"
            style={{
              background: clubGradient(club.name, club.settings.accent),
            }}
          />
        )}
        {club.active !== null && (
          <span className="dz-chip dz-dark-chip absolute right-3 top-3">
            <span
              aria-hidden
              className={`size-1.5 rounded-full ${club.active ? "bg-emerald-400" : "bg-zinc-500"}`}
            />
            {club.active ? "Active" : "Inactive"}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col px-4 pb-4">
        <span className="relative z-10 -mt-6 grid size-12 shrink-0 place-items-center overflow-hidden rounded-xl border-2 border-[var(--dz-surface-1)] bg-[var(--dz-surface-3)] text-ui font-semibold text-[var(--dz-muted)]">
          <SafeImg
            src={logo}
            alt=""
            className="size-full bg-white object-contain"
            fallback={club.name.slice(0, 2).toUpperCase()}
          />
        </span>
        <p className="mt-3 text-xs font-medium text-[var(--dz-muted)]">
          {club.category}
        </p>
        <h3 className="mt-0.5 truncate text-[15px] font-semibold tracking-[-0.01em]">
          {/* The whole card is the link (stretched), so one tab stop. */}
          <Link
            href={clubHref(club.name)}
            className="after:absolute after:inset-0 after:content-['']"
          >
            {club.name}
          </Link>
        </h3>
        {blurb && (
          <p className="mt-1 line-clamp-2 text-ui leading-snug text-[var(--dz-muted)]">
            {blurb}
          </p>
        )}
        <div className="mt-auto flex items-center justify-between gap-3 pt-4 text-xs text-[var(--dz-muted)]">
          <span className="flex items-center gap-3">
            <span className="flex items-center gap-1" title="Members">
              <Users className="size-3.5" aria-hidden />
              {s?.members ?? "—"}
              <span className="sr-only"> members</span>
            </span>
            <span className="flex items-center gap-1" title="Upcoming events">
              <CalendarClock className="size-3.5" aria-hidden />
              {s ? s.upcoming : "—"}
              <span className="sr-only"> upcoming events</span>
            </span>
          </span>
          <span className="font-medium text-[var(--dz-text)]" aria-hidden>
            View club →
          </span>
        </div>
      </div>
    </article>
  );
}

export default function ClubsPage() {
  const { clubs: rows, status, error, retry } = useClubs();
  const { stats, failed } = useDirectoryStats();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>("all");
  const [activity, setActivity] = useState<Activity>("all");
  const [sort, setSort] = useState<Sort>("az");
  const [now] = useState(() => Date.now());

  const clubs: Club[] = useMemo(
    () =>
      rows.map((r) => {
        const settings = normalizeClubPage(r.page);
        const s: Stats | null = stats
          ? (stats[r.id] ?? { members: null, upcoming: 0, last: null })
          : null;
        const active = s
          ? s.upcoming > 0 ||
            (!!s.last && now - new Date(s.last).getTime() < ACTIVE_WINDOW_MS)
          : null;
        return {
          ...r,
          settings,
          category: settings.category || "Other",
          stats: s,
          active,
        };
      }),
    [rows, stats, now]
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = clubs.filter(
      (c) =>
        (category === "all" || c.category === category) &&
        (activity === "all" ||
          c.active === null ||
          c.active === (activity === "active")) &&
        (!q ||
          [c.name, c.about, c.settings.tagline, c.category].some((v) =>
            v?.toLowerCase().includes(q)
          ))
    );
    const byName = (a: Club, b: Club) => a.name.localeCompare(b.name);
    return list.sort((a, b) => {
      if (sort === "za") return byName(b, a);
      if (sort === "members")
        return (
          (b.stats?.members ?? 0) - (a.stats?.members ?? 0) || byName(a, b)
        );
      if (sort === "upcoming")
        return (
          (b.stats?.upcoming ?? 0) - (a.stats?.upcoming ?? 0) || byName(a, b)
        );
      return byName(a, b);
    });
  }, [clubs, query, category, activity, sort]);

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of clubs) m.set(c.category, (m.get(c.category) ?? 0) + 1);
    return m;
  }, [clubs]);

  const clear = () => {
    setQuery("");
    setCategory("all");
    setActivity("all");
  };

  return (
    <div className="relative">
      <ClubsNetworkBackground />
      <div className="relative z-10 flex flex-col gap-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl leading-tight font-semibold tracking-[-0.02em] sm:text-[28px]">
              Clubs
            </h1>
            <p className="mt-1.5 text-sm text-[var(--og-muted)]">
              Clubs and communities across campus, from code and robotics to
              debate and service.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/calendar" className="og-ghost">
              <CalendarPlus className="size-4" aria-hidden /> Calendar
            </Link>
            <Link href="/events" className="og-btn">
              Browse events
            </Link>
          </div>
        </header>

        <MyClubs />

        <section aria-labelledby="all-clubs">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 id="all-clubs" className="text-lg font-semibold">
              All clubs
              <span className="ml-2 text-sm font-normal text-[var(--dz-muted)]">
                {visible.length} of {clubs.length}
              </span>
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <label className="relative">
                <span className="sr-only">Search clubs</span>
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--dz-faint)]"
                  aria-hidden
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search clubs"
                  className="dz-input w-52 pl-9 pr-3"
                />
              </label>
              <label>
                <span className="sr-only">Activity</span>
                <select
                  value={activity}
                  onChange={(e) => setActivity(e.target.value as Activity)}
                  className="dz-input px-2"
                  disabled={!stats}
                >
                  <option value="all">Any activity</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </label>
              <label>
                <span className="sr-only">Sort</span>
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value as Sort)}
                  className="dz-input px-2"
                >
                  {SORTS.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          <div
            role="group"
            aria-label="Category"
            className="dz-scroll -mx-1 mt-4 flex gap-2 overflow-x-auto px-1 pb-1"
          >
            {["all", ...CLUB_CATEGORIES].map((c) => {
              const n = c === "all" ? clubs.length : (counts.get(c) ?? 0);
              const on = category === c;
              return (
                <button
                  key={c}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setCategory(c)}
                  className={`dz-chip !h-8 shrink-0 !px-3 transition-colors ${
                    on
                      ? "!border-[var(--dz-text)] !text-[var(--dz-text)]"
                      : "hover:!text-[var(--dz-text)]"
                  }`}
                >
                  {c === "all" ? "All" : c}
                  <span className="text-[var(--dz-faint)]">{n}</span>
                </button>
              );
            })}
          </div>

          {failed && (
            <p className="mt-3 text-xs text-[var(--dz-muted)]">
              Member and event counts couldn&apos;t load right now.
            </p>
          )}

          {status === "loading" ? (
            <div
              role="status"
              aria-label="Loading clubs"
              className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-4"
            >
              {Array.from({ length: 8 }, (_, i) => (
                <div
                  key={i}
                  className="dz-card h-[236px] animate-pulse bg-[var(--dz-surface-2)]"
                />
              ))}
            </div>
          ) : status === "error" ? (
            <ErrorState
              className="mt-4"
              title="Clubs didn't load"
              message={friendlyError(error)}
              onRetry={retry}
            />
          ) : visible.length === 0 ? (
            <div className="dz-panel mt-4 flex flex-wrap items-center justify-between gap-3 p-6 text-ui text-[var(--dz-muted)]">
              No clubs match these filters.
              <button
                type="button"
                className="dz-btn dz-btn--ghost h-9"
                onClick={clear}
              >
                Clear filters
              </button>
            </div>
          ) : (
            <div className="mt-4">
              <Masonry className="grid-cols-[repeat(auto-fill,minmax(240px,1fr))]">
                {visible.map((c) => (
                  <ClubCard key={c.id} club={c} />
                ))}
              </Masonry>
            </div>
          )}
        </section>

        <p className="text-sm text-[var(--dz-muted)]">
          Want to start a new club?{" "}
          <Link
            href="/clubs/request"
            className="text-[var(--dz-accent)] hover:underline"
          >
            Send a request to the college
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
