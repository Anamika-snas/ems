"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import {
  addDays,
  format,
  isSameDay,
  startOfWeek,
  differenceInCalendarDays,
} from "date-fns";
import {
  Bell,
  CalendarCheck,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Download,
  LayoutGrid,
  LogOut,
  MapPin,
  Mail,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Settings,
  Ticket,
  User,
  UsersRound,
} from "lucide-react";
import { friendlyError } from "@/components/discover/useEvents";
import {
  useMyBookings,
  type Booking,
} from "@/components/discover/useMyBookings";
import {
  eventCategory,
  eventLocation,
  formatEventTime,
  isUpcomingEvent,
} from "@/components/discover/types";
import {
  CalendarArt,
  ClubsArt,
  GiftArt,
  TicketsArt,
} from "@/components/dashboard/illustrations";
import { HeroBackdrop } from "@/components/landing/HeroBackdrop";
import { StarMark } from "@/components/landing/HeroStar";

/* ---------- helpers ---------- */
const isConfirmed = (b: Booking) =>
  ["approved", "confirmed"].includes(
    b.registration_status?.toLowerCase() ?? ""
  );
const startOf = (b: Booking) => new Date(b.event.start_datetime!);

function countdown(target: Date, now: number) {
  const days = differenceInCalendarDays(target, now);
  if (days <= 0) return "Today";
  if (days === 1) return "Tomorrow";
  return `In ${days} days`;
}

/** Share of the wait (registration → event start) already behind you. */
function waitProgress(b: Booking, now: number) {
  const end = startOf(b).getTime();
  const begin = b.registration_date
    ? new Date(b.registration_date).getTime()
    : end - 30 * 86400000;
  if (end <= begin) return 100;
  return Math.round(
    Math.min(1, Math.max(0, (now - begin) / (end - begin))) * 100
  );
}

function exportCsv(rows: Booking[]) {
  const esc = (v: string | null | undefined) =>
    `"${(v ?? "").replace(/"/g, '""')}"`;
  const lines = [
    ["Event", "Club", "Starts", "Venue", "Status", "Pass"].join(","),
    ...rows.map((b) =>
      [
        esc(b.event.name),
        esc(b.event.club?.name),
        esc(b.event.start_datetime),
        esc(eventLocation(b.event)),
        esc(b.registration_status),
        esc(b.pass_type),
      ].join(",")
    ),
  ];
  const url = URL.createObjectURL(
    new Blob([lines.join("\n")], { type: "text/csv" })
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "my-event-bookings.csv";
  a.click();
  URL.revokeObjectURL(url);
}

/* ---------- small pieces ---------- */
function Ring({ value, color }: { value: number | null; color: string }) {
  const r = 22;
  const c = 2 * Math.PI * r;
  return (
    <div className="pd-ring">
      <svg viewBox="0 0 50 50" className="-rotate-90">
        <circle cx="25" cy="25" r={r} stroke="var(--pd-line)" />
        <circle
          className="pd-ring-fill"
          cx="25"
          cy="25"
          r={r}
          stroke={color}
          strokeDasharray={c}
          strokeDashoffset={c * (1 - (value ?? 0) / 100)}
        />
      </svg>
      <b>{value === null ? "–" : `${value}%`}</b>
    </div>
  );
}

function Skel({ h, w = "100%" }: { h: number; w?: number | string }) {
  return <div className="pd-skel" style={{ height: h, width: w }} />;
}

const RAIL = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutGrid, current: true },
  { href: "/user/profile", label: "Profile", icon: User },
  { href: "/discover", label: "Discover", icon: Compass, tag: "NEW" },
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/bookings", label: "My bookings", icon: Mail, pip: true },
  { href: "/clubs", label: "Clubs", icon: UsersRound },
];

/* ---------- page ---------- */
export default function DashboardPage() {
  const router = useRouter();
  const { data: session } = useSession();
  const { bookings, status, error, retry } = useMyBookings(
    session?.user?.email ?? null
  );
  const [now] = useState(() => Date.now());
  const [selected, setSelected] = useState(() => new Date());
  const [query, setQuery] = useState("");

  const going = useMemo(
    () =>
      bookings.filter(
        (b) => b.registration_status?.toLowerCase() !== "rejected"
      ),
    [bookings]
  );
  const upcoming = useMemo(
    () =>
      going
        .filter((b) => isUpcomingEvent(b.event, now))
        .sort((a, b) => startOf(a).getTime() - startOf(b).getTime()),
    [going, now]
  );
  const latest = useMemo(
    () =>
      [...bookings].sort(
        (a, b) =>
          new Date(b.registration_date ?? 0).getTime() -
          new Date(a.registration_date ?? 0).getTime()
      )[0],
    [bookings]
  );

  const ready = status === "ready";
  const next = upcoming[0];
  const after = upcoming[1];
  const past = going.length - upcoming.length;
  const pct = (n: number) =>
    ready ? (going.length ? Math.round((n / going.length) * 100) : 0) : null;
  const attendedPct = pct(past);
  const confirmedCount = going.filter(isConfirmed).length;
  const confirmedPct = pct(confirmedCount);

  const weekStart = startOfWeek(selected, { weekStartsOn: 1 });
  const week = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const dated = going.filter((b) => b.event.start_datetime);
  const onDay = dated
    .filter((b) => isSameDay(startOf(b), selected))
    .sort((a, b) => startOf(a).getTime() - startOf(b).getTime());

  const firstName =
    session?.user?.name?.split(" ")[0] ||
    session?.user?.email?.split("@")[0] ||
    "there";
  const initials = (n: string) =>
    n
      .split(/\s+/)
      .map((w) => w[0])
      .join("")
      .slice(0, 2)
      .toUpperCase();

  return (
    <div className="pd">
      {/* Same night sky as the landing page, fixed behind the board. */}
      <div className="pd-sky" aria-hidden>
        <HeroBackdrop />
      </div>
      <div className="pd-board">
        {/* ---------- curved rail ---------- */}
        <aside className="pd-rail" aria-label="Main navigation">
          <nav>
            <Link
              href="/"
              className="pd-logo"
              aria-label="EMS home"
              title="EMS home"
            >
              <StarMark className="size-8" />
            </Link>
            {RAIL.map(({ href, label, icon: Icon, current, tag, pip }) => (
              <Link
                key={href}
                href={href}
                aria-label={label}
                title={label}
                aria-current={current ? "page" : undefined}
              >
                <Icon className="size-[21px]" strokeWidth={1.8} aria-hidden />
                {pip && <span className="pd-pip" />}
                {tag && <span className="pd-tag">{tag}</span>}
              </Link>
            ))}
            <button
              type="button"
              aria-label="Sign out"
              title="Sign out"
              onClick={() => signOut({ callbackUrl: "/" })}
            >
              <LogOut className="size-[21px]" strokeWidth={1.8} aria-hidden />
            </button>
          </nav>
        </aside>

        <main id="main" tabIndex={-1} className="pd-main outline-none">
          {/* ---------- top bar ---------- */}
          <header className="pd-top pd-rise">
            <nav className="pd-tabs" aria-label="Sections">
              <Link href="/dashboard" aria-current="page">
                <LayoutGrid className="size-4" aria-hidden /> Dashboard
              </Link>
              <Link href="/events">
                <Ticket className="size-4" aria-hidden /> Events
              </Link>
              <Link href="/clubs">
                <UsersRound className="size-4" aria-hidden /> Clubs
              </Link>
            </nav>
            <form
              role="search"
              className="pd-search"
              onSubmit={(e) => {
                e.preventDefault();
                const q = query.trim();
                router.push(
                  q ? `/events?q=${encodeURIComponent(q)}` : "/events"
                );
              }}
            >
              <Search className="size-4 shrink-0" aria-hidden />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search events"
                aria-label="Search events"
              />
            </form>
            <div className="pd-actions">
              <Link
                href="/notifications"
                className="pd-icon"
                aria-label="Notifications"
              >
                <Bell className="size-[19px]" aria-hidden />
              </Link>
              <Link
                href="/user/profile"
                className="pd-icon"
                aria-label="Profile settings"
              >
                <Settings className="size-[19px]" aria-hidden />
              </Link>
              <button
                type="button"
                className="pd-export"
                disabled={!ready || going.length === 0}
                onClick={() => exportCsv(going)}
              >
                <Download className="size-3.5" aria-hidden /> Export data
                <span>csv</span>
              </button>
              <Link href="/events" className="pd-primary">
                Find new event
              </Link>
            </div>
          </header>

          {/* ---------- hero ---------- */}
          <section className="pd-hero">
            <div
              className="pd-hello pd-rise"
              style={{ "--i": 1 } as React.CSSProperties}
            >
              <h1>
                Hi, {firstName}!
                <span className="pd-wave" aria-hidden>
                  <StarMark className="size-9" gradientId="pd-mark-hello" />
                </span>
                <br />
                What are your plans for today?
              </h1>
              <p>
                {!ready
                  ? "Pulling together your events…"
                  : next
                    ? `Your next event, ${next.event.name}, is ${countdown(startOf(next), now).toLowerCase()}.`
                    : "Your calendar is clear. Pick something that sparks your curiosity."}
              </p>
            </div>

            <div className="pd-shortcuts">
              <Link
                href="/events"
                className="pd-shortcut pd-shortcut--add pd-rise"
                style={{ "--i": 2 } as React.CSSProperties}
              >
                <span className="pd-plus">
                  <Plus className="size-4" aria-hidden />
                </span>
                Register for an event
              </Link>
              {[
                {
                  href: "/events",
                  art: <CalendarArt />,
                  title: "Explore events",
                  sub: "Workshops, fests and talks",
                },
                {
                  href: "/bookings",
                  art: <TicketsArt />,
                  title: "My bookings",
                  sub: "Passes and registrations",
                },
                {
                  href: "/clubs",
                  art: <ClubsArt />,
                  title: "Join clubs",
                  sub: "Meet people who build",
                },
              ].map((s, i) => (
                <Link
                  key={s.title}
                  href={s.href}
                  className="pd-shortcut pd-rise"
                  style={{ "--i": i + 3 } as React.CSSProperties}
                >
                  {s.art}
                  <strong>{s.title}</strong>
                  <small>{s.sub}</small>
                </Link>
              ))}
            </div>
          </section>

          {status === "error" && (
            <div className="pd-card mt-8 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-bold">Your events didn&apos;t load</p>
                <p className="pd-muted text-sm">{friendlyError(error)}</p>
              </div>
              <button
                type="button"
                className="pd-btn pd-btn--fill"
                onClick={retry}
              >
                Try again
              </button>
            </div>
          )}

          {/* ---------- cards ---------- */}
          <div className="pd-grid">
            {/* Notifications */}
            <section
              className="pd-card pd-span-notif pd-rise"
              style={{ "--i": 6 } as React.CSSProperties}
              aria-labelledby="pd-notif"
            >
              <div className="pd-head">
                <h2 id="pd-notif">Notifications</h2>
                <Link href="/notifications" className="pd-link">
                  <Bell className="size-3.5" aria-hidden /> View all
                </Link>
              </div>
              {!ready ? (
                <div className="grid gap-3">
                  <Skel h={96} />
                  <Skel h={80} />
                </div>
              ) : (
                <>
                  <div className="pd-float">
                    <div className="pd-float-main">
                      <div className="flex items-center justify-between gap-2">
                        <p className="flex items-center gap-2 font-bold">
                          Upcoming event <span className="pd-dot" />
                        </p>
                        <MoreHorizontal
                          className="pd-muted size-4"
                          aria-hidden
                        />
                      </div>
                      <p className="pd-muted mt-1 truncate text-[11px]">
                        {next
                          ? `${next.event.name}${next.event.club ? ` | ${next.event.club.name}` : ""}`
                          : "No upcoming registrations"}
                      </p>
                      {next && (
                        <div className="pd-meta">
                          <span>
                            <CalendarDays className="size-3.5" aria-hidden />
                            {format(startOf(next), "EEE, d MMM")}
                          </span>
                          <span>
                            <Clock className="size-3.5" aria-hidden />
                            {formatEventTime(next.event.start_datetime)}
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="pd-float-side">
                      <Link href="/bookings" aria-label="Open my bookings">
                        <Ticket className="size-4" aria-hidden />
                      </Link>
                      <Link
                        href={next ? `/events/${next.event.id}` : "/events"}
                        aria-label="Open event"
                      >
                        <Pencil className="size-4" aria-hidden />
                      </Link>
                    </div>
                  </div>
                  <div className="pd-msg">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate font-bold">
                        Registration{" "}
                        <span className="pd-muted font-medium">|</span>{" "}
                        {latest?.registration_status ?? "None yet"}
                      </p>
                      <MoreHorizontal
                        className="pd-muted size-4 shrink-0"
                        aria-hidden
                      />
                    </div>
                    <p className="pd-muted mt-1 flex items-center gap-1.5 text-[11px]">
                      <Mail className="size-3" aria-hidden />
                      {latest?.event.club
                        ? `From ${latest.event.club.name}`
                        : "From the events team"}
                    </p>
                    <p className="pd-msg-quote">
                      {latest
                        ? `Your spot for ${latest.event.name} is ${latest.registration_status?.toLowerCase() ?? "being reviewed"}.`
                        : "Register for an event and updates land here."}
                    </p>
                  </div>
                </>
              )}
            </section>

            {/* Next up (assignment card) */}
            <section
              className="pd-card pd-span-next pd-rise"
              style={{ "--i": 7 } as React.CSSProperties}
              aria-labelledby="pd-next"
            >
              <div className="pd-head">
                <h2 id="pd-next">Next up</h2>
                <Link href="/bookings" className="pd-link">
                  <Pencil className="size-3.5" aria-hidden /> Manage
                </Link>
              </div>
              {!ready ? (
                <Skel h={150} />
              ) : next ? (
                <Link
                  href={`/events/${next.event.id}`}
                  className="pd-task block"
                >
                  <div className="flex items-center justify-between">
                    <div className="pd-crumbs">
                      <span>{eventCategory(next.event)}</span>
                      {next.event.club && <span>{next.event.club.name}</span>}
                    </div>
                    <MoreHorizontal className="pd-muted size-4" aria-hidden />
                  </div>
                  <div className="mt-3 flex items-start justify-between gap-3">
                    <p className="text-[16px] font-bold leading-snug">
                      {next.event.name}
                    </p>
                    <span className="pd-pill pd-pill--rose">
                      {countdown(startOf(next), now)}
                    </span>
                  </div>
                  <div className="mt-4 flex items-center justify-between gap-3">
                    <span className="pd-pill pd-pill--teal">
                      {next.pass_type ??
                        next.registration_status ??
                        "Registered"}
                    </span>
                    <span className="pd-muted flex min-w-0 items-center gap-1 text-[11px]">
                      <MapPin className="size-3 shrink-0" aria-hidden />
                      <span className="truncate">
                        {eventLocation(next.event) || "Venue TBA"}
                      </span>
                    </span>
                  </div>
                </Link>
              ) : (
                <div className="pd-task">
                  <p className="font-bold">Nothing booked yet</p>
                  <p className="pd-muted mt-1 text-sm">
                    Your next registration shows up here.
                  </p>
                </div>
              )}
              <Link href="/events" className="pd-dashed">
                <span className="pd-plus">
                  <Plus className="size-4" aria-hidden />
                </span>
                Find another event
              </Link>
            </section>

            {/* Week calendar */}
            <section
              className="pd-card pd-span-cal pd-rise"
              style={{ "--i": 8 } as React.CSSProperties}
              aria-labelledby="pd-cal"
            >
              <div className="pd-head">
                <h2 id="pd-cal">{format(selected, "MMMM yyyy")}</h2>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="pd-arrow"
                    aria-label="Previous week"
                    onClick={() => setSelected((d) => addDays(d, -7))}
                  >
                    <ChevronLeft className="size-3.5" aria-hidden />
                  </button>
                  <button
                    type="button"
                    className="pd-arrow"
                    aria-label="Next week"
                    onClick={() => setSelected((d) => addDays(d, 7))}
                  >
                    <ChevronRight className="size-3.5" aria-hidden />
                  </button>
                </div>
              </div>
              <div className="pd-week">
                {week.map((d) => (
                  <div key={d.toISOString()} className="grid">
                    <small>{format(d, "EEE")}</small>
                    <button
                      type="button"
                      aria-pressed={isSameDay(d, selected)}
                      aria-label={format(d, "EEEE d MMMM")}
                      data-event={dated.some((b) => isSameDay(startOf(b), d))}
                      onClick={() => setSelected(d)}
                    >
                      {format(d, "d")}
                    </button>
                  </div>
                ))}
              </div>
              {!ready ? (
                <div className="mt-6 grid gap-3">
                  <Skel h={18} w="60%" />
                  <Skel h={40} />
                </div>
              ) : onDay.length === 0 ? (
                <>
                  <p className="pd-slot">{format(selected, "EEEE")}</p>
                  <p className="pd-muted mt-3 text-sm">
                    None of your events on this day.
                  </p>
                </>
              ) : (
                onDay.slice(0, 3).map((b) => (
                  <div key={b.id}>
                    <p className="pd-slot">
                      {formatEventTime(b.event.start_datetime)}
                    </p>
                    <Link href={`/events/${b.event.id}`} className="pd-agenda">
                      <span className="pd-agenda-icon">
                        <UsersRound className="size-4" aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14px] font-bold">
                          {b.event.name}
                        </span>
                        <span className="pd-muted flex items-center gap-1.5 truncate text-[10.5px]">
                          {b.event.club?.name ?? "Campus event"}
                          <span
                            className="pd-dot"
                            style={{ width: 5, height: 5 }}
                          />
                          {eventCategory(b.event)}
                        </span>
                      </span>
                      <MoreHorizontal
                        className="pd-muted size-4 rotate-90"
                        aria-hidden
                      />
                    </Link>
                  </div>
                ))
              )}
            </section>

            {/* Registrations (today tasks) */}
            <section
              className="pd-card pd-span-tasks pd-rise"
              style={{ "--i": 9 } as React.CSSProperties}
              aria-labelledby="pd-regs"
            >
              <div className="pd-head">
                <div className="flex items-center">
                  <h2 id="pd-regs">Coming up</h2>
                  {upcoming.length > 0 && (
                    <div className="pd-avatars" aria-hidden>
                      {upcoming.slice(0, 3).map((b) => (
                        <span key={b.id}>
                          {initials(b.event.club?.name ?? b.event.name)}
                        </span>
                      ))}
                      <span>
                        {upcoming.length > 3 ? (
                          `+${upcoming.length - 3}`
                        ) : (
                          <Plus className="size-3" />
                        )}
                      </span>
                    </div>
                  )}
                </div>
                <Link href="/bookings" className="pd-link">
                  <CalendarCheck className="size-3.5" aria-hidden /> All
                  bookings
                </Link>
              </div>
              <div
                className={
                  ready && upcoming.length === 0 ? "flex flex-1" : "grid gap-1"
                }
              >
                {!ready &&
                  Array.from({ length: 3 }, (_, i) => <Skel key={i} h={58} />)}
                {ready && upcoming.length === 0 && (
                  <div className="pd-empty">
                    <span className="pd-empty-icon">
                      <Ticket className="size-5" aria-hidden />
                    </span>
                    <p>
                      No upcoming registrations.{" "}
                      <Link
                        href="/events"
                        className="font-bold text-[var(--pd-violet)]"
                      >
                        Explore events
                      </Link>
                    </p>
                  </div>
                )}
                {upcoming.slice(0, 4).map((b) => {
                  const p = waitProgress(b, now);
                  return (
                    <Link
                      key={b.id}
                      href={`/events/${b.event.id}`}
                      className="pd-row"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-[14px] font-bold">
                          {b.event.name}
                        </span>
                        <span className="pd-muted text-[10.5px]">
                          {format(startOf(b), "d MMM, hh:mm a")}
                        </span>
                      </span>
                      <span className="pd-hide-sm">
                        <span className="pd-muted block text-[10px]">
                          Starts
                        </span>
                        <span className="text-[12.5px] font-bold">
                          {countdown(startOf(b), now)}
                        </span>
                      </span>
                      <span className="pd-hide-sm flex items-center gap-3">
                        <span className="text-[11px] font-bold">{p}%</span>
                        <span className="pd-bar">
                          <i style={{ width: `${p}%` }} />
                        </span>
                      </span>
                      <span className="pd-muted flex items-center gap-1 text-[11px]">
                        <Ticket className="size-3.5" aria-hidden />
                        {b.registration_status ?? "Registered"}
                      </span>
                    </Link>
                  );
                })}
              </div>
            </section>

            {/* Promo */}
            <section
              className="pd-promo pd-span-promo pd-rise"
              style={{ "--i": 10 } as React.CSSProperties}
            >
              <GiftArt />
              <h3>Join a club!</h3>
              <p>
                Get early passes, member-only workshops and a crew to build
                with.
              </p>
              <Link href="/clubs">Find out more</Link>
            </section>

            {/* Rings + after-next */}
            <div className="pd-side pd-span-side">
              <div className="pd-rings">
                <div
                  className="pd-ring-card pd-rise"
                  style={{ "--i": 11 } as React.CSSProperties}
                >
                  <div className="flex items-center gap-3">
                    <Ring value={confirmedPct} color="var(--pd-teal)" />
                    <div className="min-w-0">
                      <p
                        className="pd-eyebrow"
                        style={{ color: "var(--pd-teal)" }}
                      >
                        Registrations
                      </p>
                      <p className="truncate text-[13px] font-bold">
                        Confirmed
                      </p>
                    </div>
                  </div>
                  <p className="pd-muted mt-4 text-[10.5px] leading-snug">
                    {ready
                      ? `${confirmedCount} of ${going.length} approved`
                      : "Loading…"}
                  </p>
                </div>
                <div
                  className="pd-ring-card pd-rise"
                  style={{ "--i": 12 } as React.CSSProperties}
                >
                  <div className="flex items-center gap-3">
                    <Ring value={attendedPct} color="var(--pd-rose)" />
                    <div className="min-w-0">
                      <p
                        className="pd-eyebrow"
                        style={{ color: "var(--pd-rose)" }}
                      >
                        Events
                      </p>
                      <p className="truncate text-[13px] font-bold">Attended</p>
                    </div>
                  </div>
                  <div className="mt-3 flex items-end justify-between gap-2">
                    <p className="pd-muted text-[10.5px] leading-snug">
                      {ready
                        ? `${past} done, ${upcoming.length} to go`
                        : "Loading…"}
                    </p>
                    <Link
                      href="/certificates"
                      className="pd-btn pd-btn--fill !h-6 !px-2.5 !text-[10.5px]"
                    >
                      Certs
                    </Link>
                  </div>
                </div>
              </div>

              <section
                className="pd-card pd-rise"
                style={{ "--i": 13 } as React.CSSProperties}
                aria-labelledby="pd-after"
              >
                <div className="pd-head !mb-2">
                  <h2 id="pd-after" className="truncate">
                    {after ? after.event.name : "Plan your week"}
                  </h2>
                  <Link href="/calendar" className="pd-link shrink-0">
                    <CalendarDays className="size-3.5" aria-hidden /> Calendar
                  </Link>
                </div>
                <p className="pd-muted flex items-center gap-2 text-[11px]">
                  <span
                    className="pd-dot"
                    style={{ background: "var(--pd-violet)" }}
                  />
                  {after
                    ? format(startOf(after), "MMMM d 'at' h:mm a")
                    : "After your next event"}
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <p className="min-w-0 max-w-[220px] text-[12.5px] leading-snug text-[var(--pd-ink-2)]">
                    {after
                      ? `${after.event.club?.name ?? "Campus event"}, ${eventLocation(after.event) || "venue TBA"}`
                      : "Nothing else lined up. Browse what's on this month."}
                  </p>
                  <div className="flex gap-2">
                    <Link href="/bookings" className="pd-btn pd-btn--soft">
                      Bookings
                    </Link>
                    <Link
                      href={after ? `/events/${after.event.id}` : "/events"}
                      className="pd-btn pd-btn--fill"
                    >
                      {after ? "View event" : "Browse"}
                    </Link>
                  </div>
                </div>
              </section>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
