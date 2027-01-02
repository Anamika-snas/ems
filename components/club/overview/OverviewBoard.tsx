"use client";

import { useState } from "react";
import Link from "next/link";
import { Masonry } from "@/components/shell/Masonry";
import {
  Award,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Hourglass,
  LayoutTemplate,
  MapPin,
  Megaphone,
  Ticket,
  Users,
} from "lucide-react";
import { shortDate } from "@/components/club/clubApi";
import type { ClubOverview } from "@/lib/clubs/overview";
import { MiniCalendar } from "./MiniCalendar";
import { RegistrationsChart } from "./RegistrationsChart";
import { Empty, Widget } from "./Widget";

export type OverviewData = ClubOverview & {
  members: number | null;
  applications: number | null;
  recent: {
    registrations: {
      name: string;
      event: string;
      event_id: string;
      at: string;
      status: string;
    }[];
    events: { id: string; name: string; status: string; at: string | null }[];
  };
};

const STATUS: Record<string, [string, string]> = {
  draft: ["Draft", ""],
  pending_approval: ["Waiting", "og-pill--warn"],
  under_review: ["In review", "og-pill--warn"],
  approved: ["Approved", "og-pill--ok"],
  rejected: ["Changes needed", "og-pill--bad"],
};

const REG: Record<string, [string, string]> = {
  approved: ["Confirmed", "og-pill--ok"],
  pending: ["Pending", "og-pill--warn"],
  rejected: ["Rejected", "og-pill--bad"],
  waitlist: ["Waitlist", "og-pill--wait"],
};

const when = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
});

const MUTED = "text-[var(--og-paper-muted)]";

function startsIn(ms: number) {
  const mins = Math.max(1, Math.round(ms / 60_000));
  if (mins < 60) return `Starts in ${mins} min`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `Starts in ${hours} hour${hours === 1 ? "" : "s"}`;
  return `Starts in ${Math.round(hours / 24)} days`;
}

function Tiles({ d }: { d: OverviewData }) {
  const tiles = [
    {
      label: "Upcoming events",
      Icon: CalendarClock,
      n: d.events.upcoming + d.events.ongoing,
      sub: d.events.ongoing
        ? `${d.events.ongoing} running now`
        : `${d.events.completed} completed`,
      href: "/club",
    },
    {
      label: "Registrations",
      Icon: Ticket,
      n: d.registrations.total,
      sub: `${d.registrations.confirmed.toLocaleString("en-IN")} confirmed, ${d.registrations.waitlist.toLocaleString("en-IN")} on waitlist`,
      href: "/club?view=reports",
    },
    {
      label: "Members",
      Icon: Users,
      n: d.members,
      sub:
        d.members === null
          ? "Needs database update"
          : d.applications
            ? `${d.applications} waiting to join`
            : "No open applications",
      href: "/club/members",
    },
    {
      label: "Waiting for approval",
      Icon: Hourglass,
      n: d.events.pending,
      sub: `${d.events.total} event${d.events.total === 1 ? "" : "s"} in total`,
      href: "/club",
    },
  ];
  return (
    <ul className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {tiles.map(({ label, Icon, n, sub, href }) => (
        <li key={label}>
          <Link
            href={href}
            className="og-paper block h-full p-5 transition-colors hover:border-[var(--og-line-strong)]"
          >
            <span
              className={`flex justify-between gap-2 text-xs [overflow-wrap:anywhere] ${MUTED}`}
            >
              {label}
              <Icon
                className="size-4 shrink-0 text-[var(--og-violet-2)]"
                aria-hidden
              />
            </span>
            <span className="mt-2 block text-3xl font-semibold tracking-[-0.02em]">
              {n === null ? "—" : n.toLocaleString("en-IN")}
            </span>
            <span className={`mt-1 block text-xs ${MUTED}`}>{sub}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function NextEvent({ next }: { next: OverviewData["next"] }) {
  const [now] = useState(() => Date.now());
  if (!next)
    return (
      <Widget title="Next event" className="lg:col-span-4">
        <Empty>
          Nothing coming up.{" "}
          <Link
            href="/club/event/create"
            className="underline underline-offset-4"
          >
            Create an event
          </Link>
        </Empty>
      </Widget>
    );
  const pct = next.capacity
    ? Math.min(100, Math.round((next.held / next.capacity) * 100))
    : null;
  return (
    <Widget title="Next event" className="lg:col-span-4">
      <span
        className={`og-pill self-start ${next.ongoing ? "og-pill--ok" : "og-pill--wait"}`}
      >
        {next.ongoing
          ? "Running now"
          : startsIn(new Date(next.start).getTime() - now)}
      </span>
      <p className="mt-3 line-clamp-2 text-xl leading-snug font-semibold tracking-[-0.01em]">
        {next.name}
      </p>
      <p className={`mt-3 flex items-center gap-2 text-sm ${MUTED}`}>
        <CalendarClock className="size-4 shrink-0" aria-hidden />
        {when.format(new Date(next.start))}
      </p>
      {next.venue && (
        <p className={`mt-1.5 flex items-center gap-2 text-sm ${MUTED}`}>
          <MapPin className="size-4 shrink-0" aria-hidden />
          <span className="truncate">{next.venue}</span>
        </p>
      )}
      <div className="mt-auto pt-5">
        <p className="mb-2 flex justify-between text-xs">
          <span className={MUTED}>Seats taken</span>
          <span className="font-medium">
            {next.held.toLocaleString("en-IN")}
            {next.capacity
              ? ` of ${next.capacity.toLocaleString("en-IN")}`
              : ", no limit"}
          </span>
        </p>
        {pct !== null && (
          <div className="og-meter" aria-hidden>
            <span style={{ width: `${pct}%`, background: "var(--og-chart)" }} />
          </div>
        )}
        <Link
          href={`/club/event/${next.id}`}
          className="og-ghost mt-4 h-9 w-full"
        >
          Manage event
        </Link>
      </div>
    </Widget>
  );
}

function ToDo({ d }: { d: OverviewData }) {
  const { rejected, drafts } = d.events;
  const items = [
    {
      n: rejected,
      text: `event${rejected === 1 ? "" : "s"} sent back with feedback`,
      href: "/club",
    },
    {
      n: d.applications ?? 0,
      text: `membership application${d.applications === 1 ? "" : "s"} to review`,
      href: "/club/members",
    },
    {
      n: drafts,
      text: `draft${drafts === 1 ? "" : "s"} not yet submitted`,
      href: "/club",
    },
  ].filter((i) => i.n > 0);
  return (
    <Widget title="Needs your attention">
      {items.length === 0 ? (
        <Empty>
          <CheckCircle2
            className="mx-auto mb-2 size-6 text-[var(--og-ok)]"
            aria-hidden
          />
          You&apos;re all caught up.
        </Empty>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((i) => (
            <li key={i.text}>
              <Link
                href={i.href}
                className="flex items-center gap-3 rounded-lg border border-[var(--og-paper-line)] p-3 text-sm transition-colors hover:bg-[var(--og-paper-2)]"
              >
                <span className="min-w-6 text-center text-lg font-semibold">
                  {i.n}
                </span>
                <span className="flex-1">{i.text}</span>
                <ChevronRight className={`size-4 ${MUTED}`} aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Widget>
  );
}

/** One-hue bars with the value at the end: event stages, top events. */
function Bars({
  rows,
}: {
  rows: { key: string; label: string; n: number; href?: string }[];
}) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <ul className="flex flex-col gap-3 text-sm">
      {rows.map((r) => (
        <li key={r.key}>
          <span className="flex justify-between gap-3">
            {r.href ? (
              <Link href={r.href} className="truncate hover:underline">
                {r.label}
              </Link>
            ) : (
              <span className="truncate">{r.label}</span>
            )}
            <span className="font-medium tabular-nums">
              {r.n.toLocaleString("en-IN")}
            </span>
          </span>
          <span className="mt-1.5 block h-1.5" aria-hidden>
            <span
              className="block h-full rounded-r bg-[var(--og-chart)]"
              style={{ width: `${(r.n / max) * 100}%` }}
            />
          </span>
        </li>
      ))}
    </ul>
  );
}

const SHORTCUTS = [
  ["/club/members", Users, "Members"],
  ["/club/certificates", Award, "Certificates"],
  ["/club/club-page", LayoutTemplate, "Club page"],
  ["/club?view=notices", Megaphone, "Announcements"],
] as const;

/** The club dashboard's widgets, on a 12-column grid from `lg` up. */
export function OverviewBoard({ data: d }: { data: OverviewData }) {
  const stages = [
    ["Drafts", d.events.drafts],
    ["Waiting for approval", d.events.pending],
    ["Changes needed", d.events.rejected],
    ["Scheduled to go live", d.events.scheduled],
    ["Upcoming or running", d.events.upcoming + d.events.ongoing],
    ["Completed", d.events.completed],
  ] as const;
  return (
    <div className="flex flex-col gap-4">
      <nav aria-label="Shortcuts" className="flex flex-wrap gap-2">
        {SHORTCUTS.map(([href, Icon, label]) => (
          <Link
            key={href}
            href={href}
            className="og-paper flex h-9 items-center gap-1.5 px-3 text-[13px] font-medium transition-colors hover:border-[var(--og-line-strong)]"
          >
            <Icon className="size-4 text-[var(--og-violet-2)]" aria-hidden />
            {label}
          </Link>
        ))}
      </nav>

      <Tiles d={d} />

      <div className="grid gap-4 lg:grid-cols-12">
        <RegistrationsChart trend={d.trend} className="lg:col-span-8" />
        <NextEvent next={d.next} />
      </div>

      <Masonry className="md:grid-cols-2 lg:grid-cols-3">
        <ToDo d={d} />
        <MiniCalendar dates={d.dates} />
        <Widget title="Events by stage" href="/club">
          {d.events.total === 0 ? (
            <Empty>No events yet.</Empty>
          ) : (
            <Bars
              rows={stages.map(([label, n]) => ({ key: label, label, n }))}
            />
          )}
        </Widget>

        <Widget title="Latest registrations">
          {d.recent.registrations.length === 0 ? (
            <Empty>No registrations yet.</Empty>
          ) : (
            <ul className="-my-2.5 divide-y divide-[var(--og-paper-line)] text-sm">
              {d.recent.registrations.map((r, i) => {
                const [label, tone] = REG[r.status] ?? [r.status, ""];
                return (
                  <li key={i} className="flex items-center gap-3 py-2.5">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">
                        {r.name}
                      </span>
                      <Link
                        href={`/club/event/${r.event_id}#participants`}
                        className={`block truncate text-xs hover:underline ${MUTED}`}
                      >
                        {r.event}
                      </Link>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className={`og-pill ${tone}`}>{label}</span>
                      <span className={`mt-0.5 block text-xs ${MUTED}`}>
                        {shortDate(r.at)}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Widget>

        <Widget title="Most registrations">
          {d.top.length === 0 ? (
            <Empty>Your most popular events will show here.</Empty>
          ) : (
            <Bars
              rows={d.top.map((e) => ({
                key: e.id,
                label: e.name,
                n: e.count,
                href: `/club/event/${e.id}`,
              }))}
            />
          )}
        </Widget>

        <Widget title="Recently changed events" href="/club">
          {d.recent.events.length === 0 ? (
            <Empty>No events yet.</Empty>
          ) : (
            <ul className="-my-2.5 divide-y divide-[var(--og-paper-line)] text-sm">
              {d.recent.events.map((e) => {
                const [label, tone] = STATUS[e.status] ?? [e.status, ""];
                return (
                  <li key={e.id} className="flex items-center gap-3 py-2.5">
                    <span className="min-w-0 flex-1">
                      <Link
                        href={`/club/event/${e.id}`}
                        className="block truncate font-medium hover:underline"
                      >
                        {e.name}
                      </Link>
                      <span className={`block text-xs ${MUTED}`}>
                        {shortDate(e.at)}
                      </span>
                    </span>
                    <span className={`og-pill shrink-0 ${tone}`}>{label}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </Widget>
      </Masonry>
    </div>
  );
}
