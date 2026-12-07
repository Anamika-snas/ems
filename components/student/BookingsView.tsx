"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { CalendarDays, Clock, Crown, MapPin, Users } from "lucide-react";
import type { MyTeam } from "@/app/api/me/teams/route";
import {
  useMyBookings,
  type Booking,
} from "@/components/discover/useMyBookings";
import { friendlyError } from "@/components/discover/useEvents";
import { shortRange } from "@/components/organizer/format";
import { useSampleBookings } from "@/components/demo/useSampleBookings";

type When = "upcoming" | "past";
const timeFmt = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
});

function statusPill(b: Booking) {
  if (b.pass_type === "waitlist")
    return <span className="og-pill og-pill--wait">Waitlist</span>;
  if (b.registration_status === "approved")
    return <span className="og-pill og-pill--ok">Confirmed</span>;
  if (b.registration_status === "rejected")
    return <span className="og-pill og-pill--bad">Declined</span>;
  return <span className="og-pill og-pill--warn">Pending</span>;
}

/** The student's registrations as ticket stubs, upcoming or past. */
export function BookingsView() {
  const { data: session, status: auth } = useSession();
  const email =
    auth === "authenticated" ? (session?.user?.email ?? null) : null;
  const mine = useMyBookings(email);
  const sample = useSampleBookings(!!email);
  const bookings = sample ?? mine.bookings;
  const status = sample ? "ready" : mine.status;
  const { error, retry } = mine;
  const [picked, setPicked] = useState<When | null>(null);
  const [now] = useState(() => Date.now());
  const [teams, setTeams] = useState<MyTeam[]>([]);
  useEffect(() => {
    if (!email) return;
    fetch("/api/me/teams", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((b) => b?.data?.teams && setTeams(b.data.teams))
      .catch(() => {});
  }, [email]);

  const split = useMemo(() => {
    const ends = (b: Booking) =>
      new Date(b.event.end_datetime || b.event.start_datetime || 0).getTime();
    const up = bookings
      .filter((b) => ends(b) >= now)
      .sort((a, b) => ends(a) - ends(b));
    const past = bookings
      .filter((b) => ends(b) < now)
      .sort((a, b) => ends(b) - ends(a));
    return { upcoming: up, past };
  }, [bookings, now]);

  // Until the student picks, open on Past when nothing is upcoming.
  const when: When =
    picked ??
    (split.upcoming.length === 0 && split.past.length ? "past" : "upcoming");
  const setWhen = setPicked;
  const list = split[when];
  const loading = auth === "loading" || (email && status === "loading");

  return (
    <>
      {teams.length > 0 && (
        <section aria-labelledby="my-teams-h" className="mb-8">
          <h2
            id="my-teams-h"
            className="mb-3 flex items-center gap-2 text-sm font-semibold"
          >
            <Users className="size-4" aria-hidden /> My teams
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {teams.map((t) => {
              const short = (t.team_min ?? 1) - t.members;
              return (
                <li key={t.team_id}>
                  <Link
                    href={`/events/${t.event_id}#team`}
                    className="st-dash block p-4 hover:border-[var(--og-line-strong)]"
                  >
                    <span className="flex items-center gap-2 font-semibold">
                      {t.team_name}
                      {t.role === "leader" && (
                        <Crown
                          className="size-3.5 text-[var(--og-warn-text,#b45309)]"
                          aria-label="You lead this team"
                        />
                      )}
                      <span
                        className={`og-pill ml-auto ${short > 0 ? "og-pill--warn" : "og-pill--ok"}`}
                      >
                        {short > 0
                          ? `Need ${short} more`
                          : `${t.members} members`}
                      </span>
                    </span>
                    <span className="og-sub mt-1 block truncate text-xs">
                      {t.event_name}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <div className="mb-5 flex items-center justify-between gap-3">
        <p className="og-sub">
          {status === "ready"
            ? `${bookings.length} registration${bookings.length === 1 ? "" : "s"}`
            : " "}
        </p>
        <div className="og-seg" role="group" aria-label="Show">
          {(["upcoming", "past"] as When[]).map((w) => (
            <button
              key={w}
              type="button"
              aria-pressed={when === w}
              onClick={() => setWhen(w)}
            >
              {w === "upcoming" ? "Upcoming" : "Past"} · {split[w].length}
            </button>
          ))}
        </div>
      </div>

      {status === "error" && (
        <p role="alert" className="og-note og-note--err mb-4">
          {friendlyError(error)}
          <button type="button" onClick={retry} className="ml-auto underline">
            Retry
          </button>
        </p>
      )}

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {loading
          ? [0, 1, 2].map((i) => <div key={i} className="og-skel h-[116px]" />)
          : list.map((b, i) => {
              const start = b.event.start_datetime
                ? new Date(b.event.start_datetime)
                : null;
              return (
                <Link
                  key={b.id}
                  href={`/events/${b.event.id}`}
                  className="st-ticket og-rise"
                  style={{ ["--i" as string]: i }}
                  aria-label={`${b.event.name} ticket`}
                >
                  <span className="st-ticket-stub" aria-hidden>
                    <span>{b.event.name}</span>
                  </span>
                  <span className="st-ticket-body">
                    <span className="flex items-start justify-between gap-2">
                      <h3>{b.event.name}</h3>
                      {statusPill(b)}
                    </span>
                    <ul>
                      <li>
                        <CalendarDays className="size-3 shrink-0" aria-hidden />
                        <span>
                          {shortRange(
                            b.event.start_datetime,
                            b.event.end_datetime
                          )}
                        </span>
                      </li>
                      {start && (
                        <li>
                          <Clock className="size-3 shrink-0" aria-hidden />
                          <span>From {timeFmt.format(start)}</span>
                        </li>
                      )}
                      {(b.event.venue || b.event.club) && (
                        <li>
                          <MapPin className="size-3 shrink-0" aria-hidden />
                          <span>{b.event.venue || b.event.club?.name}</span>
                        </li>
                      )}
                    </ul>
                  </span>
                </Link>
              );
            })}
      </div>

      {!loading && status === "ready" && list.length === 0 && (
        <div className="og-glass mt-2 p-8 text-center">
          <p className="font-semibold">
            {when === "upcoming"
              ? "No upcoming bookings"
              : "No past events yet"}
          </p>
          <p className="og-sub mt-1">
            {when === "upcoming"
              ? "Register for an event and your pass lands here."
              : "Events you've attended will collect here."}
          </p>
          {when === "upcoming" && (
            <Link href="/discover" className="og-btn mt-5">
              Find events
            </Link>
          )}
        </div>
      )}
    </>
  );
}
