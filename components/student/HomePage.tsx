"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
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
import { Footer } from "./Footer";
import { SafeImg } from "./SafeImg";
import { Poster } from "./Poster";

const TILE_COUNT = 8;
const dayFmt = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "numeric",
  month: "short",
});

function phaseOf(e: DiscoverEvent, now: number) {
  return eventPhase(e.start_datetime, e.end_datetime ?? e.start_datetime, now);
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
  const tiles = pool.slice(0, TILE_COUNT);
  const gridTitle = live.length
    ? upcoming.length
      ? "Live and coming up"
      : "Live Now"
    : upcoming.length
      ? "Coming Up"
      : "Recent Events";

  return (
    <div className="flex flex-1 flex-col">
      <section aria-label="Featured events">
        {status === "loading" ? (
          <div className="mx-auto w-[min(1040px,calc(100%-32px))]">
            <div className="og-skel aspect-[21/8] min-h-[220px]" />
          </div>
        ) : hero.length > 0 ? (
          <Carousel count={hero.length} label="Featured events" autoMs={6000}>
            {hero.map((e, i) => (
              <Link
                key={e.id}
                href={`/events/${e.id}`}
                className="st-slide"
                aria-label={`${e.name}, ${formatEventDate(e.start_datetime)}`}
              >
                <Poster event={e} prefer="21:9" eager={i === 0} />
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
        ) : null}
      </section>

      <div className="mx-auto mt-14 w-[min(1040px,calc(100%-32px))] space-y-14">
        {status === "error" && (
          <p role="alert" className="og-note og-note--err">
            {friendlyError(error)}
            <button type="button" onClick={retry} className="ml-auto underline">
              Retry
            </button>
          </p>
        )}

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
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {status === "loading"
              ? Array.from({ length: TILE_COUNT }, (_, i) => (
                  <div key={i} className="og-skel aspect-[4/5]" />
                ))
              : tiles.map((e, i) => {
                  const p = phaseOf(e, now);
                  return (
                    <Link
                      key={e.id}
                      href={`/events/${e.id}`}
                      className="st-tile og-rise"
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
          {status === "ready" && tiles.length === 0 && (
            <p className="og-sub py-8 text-center">
              Nothing on right now. New events show up here as clubs publish
              them.
            </p>
          )}
        </section>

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
      </div>

      <Footer />
    </div>
  );
}
