"use client";

import type React from "react";
import Link from "next/link";
import {
  Award,
  CalendarClock,
  CalendarCheck,
  CalendarDays,
  Lightbulb,
  type LucideIcon,
  MapPin,
  Megaphone,
  Sparkles,
  Ticket,
  UsersRound,
} from "lucide-react";
import type { StudentDashboard } from "@/types/api";
import type { ExploreEvent } from "@/types/api";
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
      <p role="alert" className="og-note og-note--err mx-auto max-w-7xl">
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
        className="mx-auto flex w-full max-w-7xl flex-col gap-4"
      >
        {/* The same shape as the loaded page, so nothing jumps. */}
        <div className="og-skel h-[104px] w-2/3 sm:h-14" />
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="flex min-w-0 flex-col gap-4 lg:col-span-8">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="og-skel h-[104px]" />
              ))}
            </div>
            <div className="og-skel h-[156px]" />
            <div className="og-skel h-80" />
          </div>
          <div className="og-skel h-96 lg:col-span-4" />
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
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-4">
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
            className="ml-auto shrink-0 underline max-md:-my-3 max-md:py-3"
          >
            Answer
          </Link>
        </p>
      ))}

      {/* Uneven on purpose: what you do next is wide, news is a tall side
          column. On a phone it is one list in this order. */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-8">
          <ul className="grid grid-cols-2 gap-4 max-md:gap-3 sm:grid-cols-4">
            {(
              [
                ["Registered", data.summary.registered, "/bookings", Ticket],
                ["Attended", data.summary.attended, "/activity", CalendarCheck],
                [
                  "Certificates",
                  data.summary.certificates,
                  "/certificates",
                  Award,
                ],
                ["Clubs", data.summary.clubs, "/clubs", UsersRound],
              ] as const
            ).map(([label, n, href, Icon]) => (
              <li key={label}>
                <Link
                  href={href}
                  className="og-paper block h-full p-5 transition-colors hover:border-[var(--og-line-strong)]"
                >
                  <span className="flex justify-between gap-2 text-xs text-[var(--og-muted)]">
                    {label}
                    <Icon
                      className="size-4 shrink-0 text-[var(--og-violet-2)]"
                      aria-hidden
                    />
                  </span>
                  <span className="mt-2 block text-3xl font-semibold tracking-[-0.02em]">
                    {n ?? <span aria-label="Not available">–</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {data.today.length > 0 && (
            <Block title="Today" href="/events?when=today">
              <EventList events={data.today} />
            </Block>
          )}
          <Block title="Your next events" href="/bookings">
            <EventList
              events={data.registered}
              EmptyIcon={Ticket}
              empty={
                goingToday
                  ? "Nothing else after today."
                  : "You haven't registered for anything coming up."
              }
            />
          </Block>
          <div className="grid gap-4 md:grid-cols-5">
            <Block title="Registration closing" className="md:col-span-2">
              {data.deadlines.length === 0 ? (
                <Empty Icon={CalendarClock}>
                  No deadlines in the next 7 days.
                </Empty>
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
              title="Suggested for you"
              href="/events"
              className="md:col-span-3"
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
          </div>
          {data.upcoming.length > 0 && (
            <Block title="More on campus" href="/events">
              <EventList events={data.upcoming} />
            </Block>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-4">
          <Block title="Announcements" href="/notifications">
            {notices.error ? (
              <p className="og-sub">Announcements didn&apos;t load.</p>
            ) : !notices.list ? (
              <div className="og-skel h-20" />
            ) : notices.list.length === 0 ? (
              <Empty Icon={Megaphone}>Nothing new.</Empty>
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
          <Block title="Certificates" href="/certificates">
            {data.certificates.length === 0 ? (
              <Empty Icon={Award}>
                {data.summary.certificates === null
                  ? "Certificates didn't load."
                  : "Certificates from events you attend show here."}
              </Empty>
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
        </div>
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
    <section
      aria-label={title}
      className={`og-paper flex min-w-0 flex-col p-5 ${className}`}
    >
      <div className="st-head !mb-2">
        <h2>{title}</h2>
        {href && (
          <Link href={href} className="py-1">
            See all
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

/** Centred in its card, so cards in a row match when one has nothing. */
function Empty({
  Icon,
  children,
}: {
  Icon: LucideIcon;
  children: React.ReactNode;
}) {
  return (
    <div className="my-auto flex flex-col items-center gap-2 py-6 text-center text-sm text-[var(--og-muted)]">
      <Icon className="size-5 text-[var(--og-violet-2)]" aria-hidden />
      <p>{children}</p>
    </div>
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
  EmptyIcon = Sparkles,
}: {
  events: ExploreEvent[];
  empty?: string;
  EmptyIcon?: LucideIcon;
}) {
  if (!events.length) return <Empty Icon={EmptyIcon}>{empty}</Empty>;
  return (
    <ul className="divide-y divide-[var(--og-line)]">
      {events.map((e) => (
        <li key={e.id}>
          <Link
            href={`/events/${e.id}`}
            className="group flex items-center gap-3.5 py-3"
          >
            <span className="relative size-14 shrink-0 overflow-hidden rounded-lg bg-[var(--og-paper-2)] [&_img]:size-full [&_img]:object-cover">
              {bannerFor(e, "1x1") ? (
                <Poster event={e} prefer="1x1" />
              ) : (
                <DateTile iso={e.start_datetime} />
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold group-hover:underline max-md:line-clamp-2 max-md:whitespace-normal">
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
              <span className="og-pill og-pill--ok shrink-0">Registered</span>
            ) : e.can_register ? (
              <span className="og-pill og-pill--wait shrink-0">Open</span>
            ) : null}
          </Link>
        </li>
      ))}
    </ul>
  );
}
