"use client";

import type React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import {
  inr,
  semesterLabel,
  CLUB_STATUS_LABEL,
  type ClubStatus,
} from "@/lib/admin/governance";
import { STAGE_LABEL } from "@/lib/events/lifecycle";
import type { OversightEvent } from "@/types/api";
import { QUEUES, type QueueKey } from "@/lib/admin/nav";
import { RegistrationsChart } from "@/components/club/overview/RegistrationsChart";
import { Widget } from "@/components/club/overview/Widget";
import { Alert, Loading, Pill, num, useApi, when } from "./kit";

type Overview = {
  semester: string;
  queues: Record<QueueKey, number | null>;
  trend: { day: string; count: number }[] | null;
  budget: { allocated: number; approved: number; pending: number } | null;
  clubs: Record<string, number>;
  recent: {
    id: string;
    actor_email: string | null;
    action: string;
    entity: string;
    details: Record<string, unknown>;
    created_at: string;
  }[];
};

type Monitor = {
  totals: {
    events: number;
    ongoing: number;
    upcoming: number;
    pending: number;
    registrations: number;
    attendance: number;
    confirmed: number;
    seats_left: number;
    today: number;
  };
  today: OversightEvent[];
  upcoming: OversightEvent[];
};

type Perf = {
  facts: {
    club_id: string;
    name: string;
    events: number;
    registrations: number;
    attended: number;
  }[];
};

/** What each audit area is called, for the activity list. */
const AREA: Record<string, string> = {
  event: "Event",
  club: "Club",
  club_request: "Club request",
  budget: "Budget",
  booking: "Booking",
  resource: "Venue",
  certificate: "Certificate",
  announcement: "Announcement",
  semester_review: "Semester report",
  department: "Department",
  category: "Category",
  user: "Account",
};

/**
 * Readable audit line, e.g. "Budget · approved · Hack Night". The area comes
 * from the action's prefix (not the entity), so a budget decision on a club
 * reads as a budget decision.
 */
function describe(r: Overview["recent"][number]) {
  const name =
    (r.details?.name as string) ||
    (r.details?.title as string) ||
    (r.details?.serial as string) ||
    (r.details?.purpose as string) ||
    "";
  const dot = r.action.indexOf(".");
  const area = dot > 0 ? r.action.slice(0, dot) : r.entity;
  const what = (dot > 0 ? r.action.slice(dot + 1) : r.action).replace(
    /[._]/g,
    " "
  );
  const label =
    AREA[area] ??
    area.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
  return `${label} · ${what}${name ? ` · ${name}` : ""}`;
}

/** What waits for the admin. A queue that couldn't be read says so. */
function Decisions({ queues }: { queues: Overview["queues"] }) {
  const cards = QUEUES.filter((x) => queues[x.key] !== 0);
  return (
    <section aria-labelledby="decisions">
      <h2 id="decisions" className="mb-3 text-base font-semibold">
        Needs your decision
      </h2>
      {cards.length === 0 ? (
        <p className="og-paper p-5 text-sm text-[var(--dz-muted)]">
          Nothing waiting. All queues are clear.
        </p>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-4 max-sm:grid-cols-2 max-sm:gap-3">
          {cards.map((x) => (
            <li key={x.key}>
              <Link
                href={`/admin?tab=${x.tab}`}
                className="og-paper block h-full p-5 hover:!border-[var(--dz-accent)]"
              >
                {queues[x.key] === null ? (
                  <span className="block text-sm text-[var(--dz-muted)]">
                    Not available
                  </span>
                ) : (
                  <span className="block text-3xl font-semibold tabular-nums text-[var(--dz-warn)] max-sm:text-2xl">
                    {num(queues[x.key])}
                  </span>
                )}
                <span className="mt-1 block text-sm font-medium">
                  {x.label}
                </span>
                <span className="mt-3 flex items-center gap-1.5 text-sm text-[var(--dz-accent)] max-sm:mt-1.5">
                  Review <ArrowRight className="size-4" aria-hidden />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Budget({ budget }: { budget: Overview["budget"] }) {
  if (!budget)
    return (
      <p className="text-sm text-[var(--dz-muted)]">
        Budgets are not set up yet.
      </p>
    );
  const { allocated, approved, pending } = budget;
  const over = approved > allocated;
  return (
    <>
      <p className="text-sm">
        <strong className="text-2xl font-semibold">{inr(approved)}</strong>{" "}
        <span className="text-[var(--dz-muted)]">
          approved of {inr(allocated)}
        </span>
      </p>
      <div
        aria-hidden
        className="my-3 h-2 overflow-hidden rounded-full bg-[var(--dz-surface-3)]"
      >
        <div
          className={`h-full rounded-full ${over ? "bg-[var(--dz-err)]" : "bg-[var(--dz-accent)]"}`}
          style={{
            width: `${over ? 100 : allocated ? (approved / allocated) * 100 : 0}%`,
          }}
        />
      </div>
      <Rows
        rows={[
          [
            over ? "Over budget by" : "Remaining",
            inr(Math.abs(allocated - approved)),
          ],
          ["Pending requests", inr(pending)],
        ]}
      />
    </>
  );
}

function Rows({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="space-y-2 text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-3">
          <dt className="text-[var(--dz-muted)]">{k}</dt>
          <dd className="tabular-nums">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function AdminHome() {
  const ov = useApi<Overview>("/api/admin/overview");
  const mon = useApi<Monitor>("/api/oversight/monitor", { every: 30_000 });
  const perf = useApi<Perf>("/api/oversight/performance");

  if (!ov.data || !mon.data) {
    const error = ov.error ?? mon.error;
    return error ? <Alert>{error}</Alert> : <Loading />;
  }
  const t = mon.data.totals;
  const top = [...(perf.data?.facts ?? [])]
    .filter((c) => c.events)
    .sort((a, b) => b.registrations - a.registrations || b.events - a.events)
    .slice(0, 5);
  const numbers: [string, string, string][] = [
    ["Happening now", num(t.ongoing), `${num(t.today)} today`],
    ["Upcoming events", num(t.upcoming), `${num(t.events)} approved in all`],
    ["Registrations", num(t.registrations), `${num(t.confirmed)} confirmed`],
    [
      "Attendance",
      t.confirmed ? `${Math.round((t.attendance / t.confirmed) * 100)}%` : "—",
      `${num(t.attendance)} checked in`,
    ],
  ];

  return (
    <div className="flex flex-col gap-6">
      <Decisions queues={ov.data.queues} />

      <dl className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {numbers.map(([label, value, sub]) => (
          <div key={label} className="og-paper p-5">
            <dt className="text-sm text-[var(--dz-muted)]">{label}</dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums">
              {value}
            </dd>
            <dd className="mt-0.5 text-xs text-[var(--dz-muted)]">{sub}</dd>
          </div>
        ))}
      </dl>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-6">
          {ov.data.trend?.some((d) => d.count) ? (
            <RegistrationsChart trend={ov.data.trend} />
          ) : (
            <Widget title="Registrations per day">
              {ov.data.trend ? (
                <p className="text-sm text-[var(--dz-muted)]">
                  No registrations in the last 30 days.
                </p>
              ) : (
                <Alert>
                  Could not load registrations. Reload to try again.
                </Alert>
              )}
            </Widget>
          )}
          <Widget
            title={`Today · ${mon.data.today.length}`}
            href="/admin?tab=monitoring"
            linkLabel="Live monitoring"
          >
            <EventList events={mon.data.today} empty="No events today." />
          </Widget>
          <Widget
            title="Coming up (14 days)"
            href="/admin?tab=calendar"
            linkLabel="Calendar"
          >
            <EventList
              events={mon.data.upcoming.slice(0, 8)}
              empty="Nothing scheduled in the next two weeks."
            />
          </Widget>
          <Widget
            title="Recent admin activity"
            href="/admin?tab=audit"
            linkLabel="Full audit log"
          >
            {ov.data.recent.length === 0 ? (
              <p className="text-sm text-[var(--dz-muted)]">
                No activity recorded yet.
              </p>
            ) : (
              <ol className="space-y-3 text-sm">
                {ov.data.recent.map((r) => (
                  <li
                    key={r.id}
                    className="flex flex-wrap justify-between gap-x-4"
                  >
                    <span>{describe(r)}</span>
                    <span className="text-xs text-[var(--dz-muted)]">
                      {r.actor_email ?? "system"} · {when(r.created_at)}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </Widget>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <Widget
            title={`Budget · ${semesterLabel(ov.data.semester)}`}
            href="/admin?tab=budget"
            linkLabel="Details"
          >
            <Budget budget={ov.data.budget} />
          </Widget>
          <Widget title="Clubs by status" href="/admin?tab=clubs">
            <Rows
              rows={Object.entries(ov.data.clubs).map(([k, v]) => [
                CLUB_STATUS_LABEL[k as ClubStatus] ?? k,
                num(v),
              ])}
            />
          </Widget>
          <Widget
            title="Most active clubs (this semester)"
            href="/admin?tab=performance"
            linkLabel="Details"
          >
            {perf.error && !perf.data ? (
              <Alert>{perf.error}</Alert>
            ) : !perf.data ? (
              <Loading />
            ) : top.length === 0 ? (
              <p className="text-sm text-[var(--dz-muted)]">
                No events held yet this semester.
              </p>
            ) : (
              <ol className="space-y-3 text-sm">
                {top.map((c) => (
                  <li key={c.club_id}>
                    <span className="block truncate">{c.name}</span>
                    <span className="text-xs tabular-nums text-[var(--dz-muted)]">
                      {c.events} events · {num(c.registrations)} joined
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </Widget>
        </div>
      </div>
    </div>
  );
}

export function EventList({
  events,
  empty,
}: {
  events: OversightEvent[];
  empty: string;
}) {
  if (!events.length)
    return <p className="text-sm text-[var(--dz-muted)]">{empty}</p>;
  return (
    <ul className="divide-y divide-[var(--dz-border)] rounded-xl border border-[var(--dz-border)]">
      {events.map((e) => (
        <li
          key={e.id}
          className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-sm"
        >
          <div className="min-w-0 flex-1 basis-full sm:basis-0">
            <Link
              href={`/events/${e.id}`}
              className="font-medium text-[var(--dz-text)] hover:underline"
            >
              {e.name}
            </Link>
            <p className="text-xs text-[var(--dz-muted)]">
              {e.club_name ?? "College"} · {when(e.start_datetime)}
              {e.venue ? ` · ${e.venue}` : ""}
            </p>
          </div>
          <span className="text-xs tabular-nums text-[var(--dz-muted)]">
            {num(e.confirmed)} confirmed · {num(e.attended)} in
          </span>
          <Pill
            tone={
              e.stage === "ongoing"
                ? "ok"
                : e.stage === "cancelled"
                  ? "err"
                  : "muted"
            }
          >
            {STAGE_LABEL[e.stage]}
          </Pill>
        </li>
      ))}
    </ul>
  );
}
