"use client";

import type React from "react";
import Link from "next/link";
import {
  Award,
  CalendarClock,
  CalendarDays,
  Lightbulb,
  MapPin,
  UsersRound,
} from "lucide-react";
import type { StudentDashboard } from "@/app/api/me/dashboard/route";
import type { ExploreEvent } from "@/lib/student/explore";
import { useApi } from "@/components/admin/kit";
import { useAnnouncements } from "@/components/announcements/AnnouncementFeed";
import { shortRange } from "@/components/organizer/format";
import { bannerFor, Poster } from "./Poster";
import { yearLabel } from "./ProfileView";

const timeFmt = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
});
const closeFmt = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});

/** The student's home: what is on now, what is next, what needs doing. */
export function DashboardView() {
  const { data, error, reload } = useApi<StudentDashboard>("/api/me/dashboard");
  const notices = useAnnouncements();

  if (error && !data)
    return (
      <p role="alert" className="og-note og-note--err mx-auto max-w-5xl">
        {error}
        <button type="button" onClick={reload} className="ml-auto underline">
          Retry
        </button>
      </p>
    );
  if (!data)
    return (
      <div
        role="status"
        aria-label="Loading your home"
        className="mx-auto grid max-w-5xl gap-5"
      >
        <div className="og-skel h-16 w-2/3" />
        <div className="og-skel h-20" />
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="og-skel h-64" />
          <div className="og-skel h-64" />
        </div>
      </div>
    );

  const s = data.student;
  // Until a student sets their name, it is the roll number from their email.
  const named = s.name.toLowerCase() !== s.roll_no?.toLowerCase();
  const first = s.name.split(" ")[0];
  const goingToday = data.today.some((e) => e.registered);
  const line = [
    s.roll_no,
    s.department || s.branch,
    yearLabel(s.year_of_study),
  ].filter(Boolean);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="og-h1">{named ? `Hello, ${first}` : "Hello"}</h1>
          {line.length > 0 && <p className="og-sub mt-1">{line.join(" · ")}</p>}
          {!named && (
            <p className="og-sub mt-1 text-xs">
              <Link href="/user/profile" className="underline">
                Add your name
              </Link>{" "}
              for passes and certificates.
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/suggest" className="og-ghost">
            <Lightbulb className="size-4" aria-hidden /> Suggest an event
          </Link>
          <Link href="/events" className="og-btn">
            Explore events
          </Link>
        </div>
      </header>

      {data.invites.map((i) => (
        <p key={i.event_id} className="og-note og-note--info">
          <UsersRound className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            You&apos;re invited to a team for <strong>{i.event_name}</strong>.
          </span>
          <Link
            href={`/events/${i.event_id}#team`}
            className="ml-auto shrink-0 underline"
          >
            Answer
          </Link>
        </p>
      ))}

      <ul className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-[var(--og-line)] bg-[var(--og-line)] sm:grid-cols-4">
        {(
          [
            ["Registered", data.summary.registered, "/bookings"],
            ["Attended", data.summary.attended, "/activity"],
            ["Certificates", data.summary.certificates, "/certificates"],
            ["Clubs", data.summary.clubs, "/clubs"],
          ] as const
        ).map(([label, n, href]) => (
          <li key={label} className="bg-[var(--og-glass-strong)]">
            <Link href={href} className="block px-4 py-3 hover:brightness-125">
              <span className="block text-xs text-[var(--og-muted)]">
                {label}
              </span>
              <span className="mt-1 block text-xl font-semibold tabular-nums">
                {n ?? <span aria-label="Not available">–</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>

      {/* On a phone both columns become one list, deadlines near the top. */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex min-w-0 flex-col gap-5 max-lg:contents">
          {data.today.length > 0 && (
            <Block title="Today" href="/events?when=today">
              <EventList events={data.today} />
            </Block>
          )}
          <Block title="Your next events" href="/bookings">
            <EventList
              events={data.registered}
              empty={
                goingToday
                  ? "Nothing else after today."
                  : "You haven't registered for anything coming up."
              }
            />
          </Block>
          <Block
            title="Suggested for you"
            href="/events"
            className="max-lg:order-2"
          >
            {!data.has_interests && (
              <p className="og-sub mb-2 text-xs">
                <Link href="/user/profile#interests" className="underline">
                  Pick your interests
                </Link>{" "}
                for better suggestions.
              </p>
            )}
            <EventList
              events={data.suggested}
              empty="Nothing open for registration right now."
            />
          </Block>
          {data.upcoming.length > 0 && (
            <Block
              title="More on campus"
              href="/events"
              className="max-lg:order-2"
            >
              <EventList events={data.upcoming} />
            </Block>
          )}
        </div>

        <aside className="flex min-w-0 flex-col gap-5 max-lg:contents">
          <Block title="Registration closing" className="max-lg:order-1">
            {data.deadlines.length === 0 ? (
              <p className="og-sub">No deadlines in the next 7 days.</p>
            ) : (
              <ul className="divide-y divide-[var(--og-line)]">
                {data.deadlines.map((e) => (
                  <li key={e.id}>
                    <Link
                      href={`/events/${e.id}`}
                      className="block py-2.5 hover:underline"
                    >
                      <span className="block truncate text-sm font-medium">
                        {e.name}
                      </span>
                      <span className="mt-0.5 flex items-center gap-1.5 text-xs text-[var(--og-muted)]">
                        <CalendarClock className="size-3.5" aria-hidden />
                        {closeFmt.format(new Date(e.closes_at!))}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Block>
          <Block
            title="Announcements"
            href="/notifications"
            className="max-lg:order-3"
          >
            {notices.error ? (
              <p className="og-sub">Announcements didn&apos;t load.</p>
            ) : !notices.list ? (
              <div className="og-skel h-20" />
            ) : notices.list.length === 0 ? (
              <p className="og-sub">Nothing new.</p>
            ) : (
              <ul className="divide-y divide-[var(--og-line)]">
                {notices.list.slice(0, 4).map((a) => (
                  <li key={a.id} className="py-2.5">
                    <p className="text-sm font-medium">{a.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-[var(--og-muted)]">
                      {a.club_name ?? "College"} · {a.body}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Block>
          <Block
            title="Certificates"
            href="/certificates"
            className="max-lg:order-3"
          >
            {data.certificates.length === 0 ? (
              <p className="og-sub">
                {data.summary.certificates === null
                  ? "Certificates didn't load."
                  : "None yet."}
              </p>
            ) : (
              <ul className="divide-y divide-[var(--og-line)]">
                {data.certificates.map((c) => (
                  <li key={c.id}>
                    <Link
                      href={`/certificate/${c.id}`}
                      className="flex items-center gap-2.5 py-2.5 text-sm hover:underline"
                    >
                      <Award
                        className="size-4 shrink-0 text-[var(--og-muted)]"
                        aria-hidden
                      />
                      <span className="min-w-0 truncate">{c.event_name}</span>
                      <span className="ml-auto shrink-0 text-xs text-[var(--og-muted)]">
                        {c.kind === "winner" ? "Winner" : "Participation"}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Block>
        </aside>
      </div>
    </div>
  );
}

function Block({
  title,
  href,
  className = "",
  children,
}: {
  title: string;
  href?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-label={title} className={`st-block min-w-0 ${className}`}>
      <div className="st-head !mb-2">
        <h2>{title}</h2>
        {href && <Link href={href}>See all</Link>}
      </div>
      {children}
    </section>
  );
}

/** Day and month, for events without a banner. */
function DateTile({ iso }: { iso: string | null }) {
  if (!iso) return null;
  const d = new Date(iso);
  return (
    <span
      aria-hidden
      className="grid size-full place-content-center text-center leading-none"
    >
      <span className="text-lg font-semibold tabular-nums">{d.getDate()}</span>
      <span className="mt-1 text-[11px] text-[var(--og-muted)]">
        {d.toLocaleDateString("en-IN", { month: "short" })}
      </span>
    </span>
  );
}

function EventList({
  events,
  empty,
}: {
  events: ExploreEvent[];
  empty?: string;
}) {
  if (!events.length) return <p className="og-sub">{empty}</p>;
  return (
    <ul className="divide-y divide-[var(--og-line)]">
      {events.map((e) => (
        <li key={e.id}>
          <Link
            href={`/events/${e.id}`}
            className="group flex items-center gap-3.5 py-3"
          >
            <span className="relative size-14 shrink-0 overflow-hidden rounded-md bg-white/5">
              {bannerFor(e, "1x1") ? (
                <Poster event={e} prefer="1x1" />
              ) : (
                <DateTile iso={e.start_datetime} />
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold group-hover:underline">
                {e.name}
              </span>
              <span className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-[var(--og-muted)]">
                <span className="inline-flex items-center gap-1">
                  <CalendarDays className="size-3.5" aria-hidden />
                  {shortRange(e.start_datetime, e.end_datetime ?? null)}
                  {e.start_datetime &&
                    `, ${timeFmt.format(new Date(e.start_datetime))}`}
                </span>
                {e.venue && (
                  <span className="inline-flex min-w-0 items-center gap-1">
                    <MapPin className="size-3.5 shrink-0" aria-hidden />
                    <span className="truncate">{e.venue}</span>
                  </span>
                )}
              </span>
            </span>
            {e.registered ? (
              <span className="og-pill og-pill--ok">Registered</span>
            ) : e.can_register ? (
              <span className="og-pill">Open</span>
            ) : null}
          </Link>
        </li>
      ))}
    </ul>
  );
}
