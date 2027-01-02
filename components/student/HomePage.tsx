"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarDays, Sparkles, UsersRound } from "lucide-react";
import { clubGradient } from "@/lib/clubs/cover";
import {
  useClubs,
  useEvents,
  friendlyError,
} from "@/components/discover/useEvents";
import {
  clubHref,
  clubLogo,
  formatEventDate,
  type DiscoverEvent,
} from "@/components/discover/types";
import { eventPhase } from "@/components/organizer/format";
import { Carousel } from "./Carousel";
import { SafeImg } from "./SafeImg";
import { Poster } from "./Poster";

/** One double-size tile and eight small ones fill 2, 3 and 4 columns. */
const TILE_COUNT = 9;
const dayFmt = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "numeric",
  month: "short",
});

function phaseOf(e: DiscoverEvent, now: number) {
  return eventPhase(e.start_datetime, e.end_datetime ?? e.start_datetime, now);
}

const NEXT_STEPS = [
  {
    href: "/calendar",
    Icon: CalendarDays,
    title: "Campus calendar",
    text: "See every event by month, week or day.",
  },
  {
    href: "/teams",
    Icon: UsersRound,
    title: "Teams",
    text: "Join a team or answer an invitation.",
  },
  {
    href: "/clubs/request",
    Icon: Sparkles,
    title: "Start a club",
    text: "Send your idea to the college.",
  },
];

/** Big picture and a few words, while there is no event to feature. */
function Welcome({ clubs }: { clubs: ReturnType<typeof useClubs>["clubs"] }) {
  const logos = clubs
    .map((c) => ({
      id: c.id,
      name: c.name,
      src: c.avatar_url || clubLogo(c.name),
    }))
    .filter((c) => c.src)
    .slice(0, 6);
  return (
    <div className="og-paper mx-auto grid w-[min(1040px,calc(100%-32px))] overflow-hidden max-md:w-full md:grid-cols-5">
      <div
        aria-hidden
        className="grid min-h-52 place-content-center p-8 md:col-span-3 md:min-h-80"
        style={{ background: clubGradient("ems mlrit") }}
      >
        <ul className="grid grid-cols-3 gap-4 sm:gap-6">
          {logos.map((l) => (
            <li
              key={l.id}
              className="grid size-16 place-items-center overflow-hidden rounded-2xl bg-white text-xl font-semibold text-[#18181b] shadow-lg sm:size-20"
            >
              <SafeImg
                src={l.src}
                alt=""
                className="size-full object-contain"
                fallback={l.name.charAt(0).toUpperCase()}
              />
            </li>
          ))}
        </ul>
      </div>
      <div className="flex flex-col justify-center p-6 md:col-span-2 md:p-8">
        <h2 className="text-2xl leading-tight font-semibold tracking-[-0.02em]">
          Nothing on right now
        </h2>
        <p className="mt-2 text-sm text-[var(--og-muted)]">
          New events show up here as clubs publish them. Until then, find a club
          to follow.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link href="/clubs" className="og-btn">
            Browse clubs
          </Link>
          <Link href="/suggest" className="og-ghost">
            Suggest an event
          </Link>
        </div>
      </div>
    </div>
  );
}

export function HomePage() {
  const { events, status, error, retry } = useEvents({
    approvedOnly: true,
    ascending: true,
  });
  const clubs = useClubs();
  const [now] = useState(() => Date.now());

  const { live, upcoming, recent } = useMemo(() => {
    const live: DiscoverEvent[] = [];
    const upcoming: DiscoverEvent[] = [];
    const recent: DiscoverEvent[] = [];
    for (const e of events) {
      const p = phaseOf(e, now);
      if (p === "live") live.push(e);
      else if (p === "upcoming") upcoming.push(e);
      else recent.unshift(e); // events are oldest-first; newest past first
    }
    return { live, upcoming, recent };
  }, [events, now]);

  // Live first, then the soonest upcoming. When nothing is on or coming up,
  // show the most recent events so the page never goes blank.
  const current = [...live, ...upcoming];
  const pool = current.length ? current : recent;
  const hero = pool.slice(0, 5);
  // A single event is already the banner above; don't show it twice.
  const tiles = pool.length > 1 ? pool.slice(0, TILE_COUNT) : [];
  // The double-size tile needs neighbours to sit beside it.
  const bigFirst = tiles.length >= 5 || status === "loading";
  const columns = bigFirst
    ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4"
    : [
        "",
        "",
        "grid-cols-2",
        "grid-cols-2 sm:grid-cols-3",
        "grid-cols-2 sm:grid-cols-4",
      ][tiles.length];
  const gridTitle = live.length
    ? upcoming.length
      ? "Live and coming up"
      : "Live Now"
    : upcoming.length
      ? "Coming Up"
      : "Recent Events";

  return (
    <div className="flex flex-1 flex-col">
      <h1 className="sr-only">Discover events and clubs</h1>
      <section aria-label="Featured events">
        {status === "loading" ? (
          <div className="mx-auto w-[min(1040px,calc(100%-32px))] max-md:w-full">
            <div className="og-skel aspect-square min-[641px]:aspect-[21/9]" />
          </div>
        ) : hero.length > 0 ? (
          <Carousel count={hero.length} label="Featured events" autoMs={6000}>
            {hero.map((e, i) => (
              <Link key={e.id} href={`/events/${e.id}`} className="st-slide">
                <Poster event={e} prefer="21:9" phone="1x1" eager={i === 0} />
                <div className="st-slide-copy">
                  {phaseOf(e, now) === "live" ? (
                    <span className="og-pill og-pill--ok">Live now</span>
                  ) : (
                    <span className="og-pill og-pill--wait">
                      {phaseOf(e, now) === "past"
                        ? "Recently held"
                        : e.start_datetime
                          ? dayFmt.format(new Date(e.start_datetime))
                          : "Soon"}
                    </span>
                  )}
                  <h2 className="mt-3">{e.name}</h2>
                  <p className="mt-2 text-sm text-[var(--og-muted)]">
                    {e.club?.name ?? "Club event"}
                    {e.venue ? ` · ${e.venue}` : ""}
                  </p>
                  <span className="og-btn og-btn--sm mt-4">
                    View event <ArrowRight className="size-3.5" aria-hidden />
                  </span>
                </div>
              </Link>
            ))}
          </Carousel>
        ) : status === "ready" ? (
          <Welcome clubs={clubs.clubs} />
        ) : null}
      </section>

      <div className="mx-auto mt-14 w-[min(1040px,calc(100%-32px))] space-y-14 max-md:mt-5 max-md:w-full max-md:space-y-7">
        {status === "error" && (
          <p role="alert" className="og-note og-note--err">
            {friendlyError(error)}
            <button type="button" onClick={retry} className="ml-auto underline">
              Retry
            </button>
          </p>
        )}

        {(status !== "ready" || tiles.length > 0) && (
          <section aria-labelledby="live-h">
            <div className="st-head">
              <h2 id="live-h">
                {live.length > 0 && <i className="og-dot og-dot--live" />}
                {gridTitle}
              </h2>
              <Link href="/events">
                All events <ArrowRight className="inline size-3" aria-hidden />
              </Link>
            </div>
            <div className={`grid gap-4 max-md:gap-3 ${columns}`}>
              {status === "loading"
                ? Array.from({ length: TILE_COUNT }, (_, i) => (
                    <div
                      key={i}
                      className={`og-skel aspect-square ${i === 0 ? "col-span-2 row-span-2" : ""}`}
                    />
                  ))
                : tiles.map((e, i) => {
                    const p = phaseOf(e, now);
                    return (
                      <Link
                        key={e.id}
                        href={`/events/${e.id}`}
                        className={`st-tile og-rise ${bigFirst && i === 0 ? "col-span-2 row-span-2" : ""}`}
                        style={{ ["--i" as string]: i }}
                      >
                        <Poster event={e} prefer="1x1" />
                        {p === "live" && (
                          <span className="og-pill og-pill--ok">Live</span>
                        )}
                        <span className="st-tile-copy">
                          <strong>{e.name}</strong>
                          <small>
                            {e.club?.name ? `${e.club.name} · ` : ""}
                            {formatEventDate(e.start_datetime)}
                          </small>
                        </span>
                      </Link>
                    );
                  })}
            </div>
          </section>
        )}

        <section aria-labelledby="clubs-h">
          <div className="st-head">
            <h2 id="clubs-h">Browse by club</h2>
            <Link href="/clubs">
              All clubs <ArrowRight className="inline size-3" aria-hidden />
            </Link>
          </div>
          {clubs.status === "error" && (
            <p role="alert" className="og-sub">
              Clubs didn&apos;t load. Reload the page to try again.
            </p>
          )}
          <div className="st-orbs">
            {clubs.status === "loading"
              ? Array.from({ length: 6 }, (_, i) => (
                  <div
                    key={i}
                    className="og-skel size-[84px] shrink-0 !rounded-full"
                  />
                ))
              : clubs.clubs.map((c) => {
                  const logo = c.avatar_url || clubLogo(c.name);
                  return (
                    <Link key={c.id} href={clubHref(c.name)} className="st-orb">
                      <span aria-hidden>
                        <SafeImg
                          src={logo}
                          alt=""
                          loading="lazy"
                          fallback={c.name.charAt(0).toUpperCase()}
                        />
                      </span>
                      <span>{c.name}</span>
                    </Link>
                  );
                })}
          </div>
        </section>

        <ul className="grid gap-4 max-md:gap-3 sm:grid-cols-3">
          {NEXT_STEPS.map(({ href, Icon, title, text }) => (
            <li key={href}>
              <Link
                href={href}
                className="og-paper block h-full p-5 transition-colors hover:border-[var(--og-line-strong)]"
              >
                <Icon
                  className="size-5 text-[var(--og-violet-2)]"
                  aria-hidden
                />
                <strong className="mt-3 block text-sm font-semibold">
                  {title}
                </strong>
                <span className="mt-1 block text-sm text-[var(--og-muted)]">
                  {text}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
