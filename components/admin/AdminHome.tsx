"use client";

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
import { Alert, Loading, Pill, Section, Stats, num, useApi, when } from "./kit";

type Overview = {
  semester: string;
  queues: Record<
    "events" | "clubRequests" | "budgets" | "bookings" | "reviews" | "results",
    number | null
  >;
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

const QUEUES: { key: keyof Overview["queues"]; label: string; tab: string }[] =
  [
    { key: "events", label: "Events to review", tab: "approvals" },
    { key: "clubRequests", label: "Club requests", tab: "club-requests" },
    { key: "budgets", label: "Budget requests", tab: "budget" },
    { key: "bookings", label: "Booking requests", tab: "resources" },
    { key: "reviews", label: "Semester reports", tab: "semester-reviews" },
    { key: "results", label: "Results to verify", tab: "certificates" },
  ];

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

export function AdminHome() {
  const ov = useApi<Overview>("/api/admin/overview");
  const mon = useApi<Monitor>("/api/oversight/monitor", { every: 30_000 });
  const perf = useApi<Perf>("/api/oversight/performance");

  if (ov.error || mon.error) return <Alert>{ov.error ?? mon.error}</Alert>;
  if (!ov.data || !mon.data) return <Loading />;
  const t = mon.data.totals;
  const q = ov.data.queues;
  const waiting = QUEUES.filter((x) => (q[x.key] ?? 0) > 0);
  const top = [...(perf.data?.facts ?? [])]
    .sort((a, b) => b.registrations - a.registrations || b.events - a.events)
    .slice(0, 5);

  return (
    <div className="flex flex-col gap-8">
      <Stats
        items={[
          {
            label: "Events (approved)",
            value: num(t.events),
            sub: `${num(t.upcoming)} upcoming`,
          },
          {
            label: "Happening now",
            value: num(t.ongoing),
            sub: `${num(t.today)} today`,
            tone: t.ongoing ? "ok" : undefined,
          },
          {
            label: "Waiting for review",
            value: num(t.pending),
            tone: t.pending ? "warn" : undefined,
          },
          {
            label: "Registrations",
            value: num(t.registrations),
            sub: `${num(t.confirmed)} confirmed`,
          },
          {
            label: "Attendance",
            value: num(t.attendance),
            sub: t.confirmed
              ? `${Math.round((t.attendance / t.confirmed) * 100)}% of confirmed`
              : "—",
          },
          {
            label: "Seats left",
            value: num(t.seats_left),
            sub: "upcoming + running",
          },
        ]}
      />

      <div className="grid grid-cols-1 gap-8 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-8">
          <Section title="Needs your decision">
            {waiting.length === 0 ? (
              <p className="text-sm text-[var(--dz-muted)]">
                Nothing waiting. All queues are clear.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--dz-border)] rounded-xl border border-[var(--dz-border)]">
                {waiting.map((x) => (
                  <li key={x.key}>
                    <Link
                      href={`/admin?tab=${x.tab}`}
                      className="flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-[var(--dz-surface-1)]"
                    >
                      <span className="text-[var(--dz-text)]">{x.label}</span>
                      <span className="flex items-center gap-3">
                        <span className="font-semibold tabular-nums text-[var(--dz-warn)]">
                          {q[x.key]}
                        </span>
                        <ArrowRight
                          className="size-4 text-[var(--dz-muted)]"
                          aria-hidden
                        />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section
            title={`Today · ${mon.data.today.length}`}
            action={
              <Link
                href="/admin?tab=monitoring"
                className="text-xs text-[var(--dz-accent)] hover:underline"
              >
                Live monitoring
              </Link>
            }
          >
            <EventList events={mon.data.today} empty="No events today." />
          </Section>

          <Section
            title="Coming up (14 days)"
            action={
              <Link
                href="/admin?tab=calendar"
                className="text-xs text-[var(--dz-accent)] hover:underline"
              >
                Calendar
              </Link>
            }
          >
            <EventList
              events={mon.data.upcoming.slice(0, 8)}
              empty="Nothing scheduled in the next two weeks."
            />
          </Section>

          <Section title="Recent admin activity">
            {ov.data.recent.length === 0 ? (
              <p className="text-sm text-[var(--dz-muted)]">
                No activity recorded yet.
              </p>
            ) : (
              <ol className="space-y-2 text-sm">
                {ov.data.recent.map((r) => (
                  <li
                    key={r.id}
                    className="flex flex-wrap justify-between gap-x-4"
                  >
                    <span className="text-[var(--dz-text)]">{describe(r)}</span>
                    <span className="text-xs text-[var(--dz-muted)]">
                      {r.actor_email ?? "system"} · {when(r.created_at)}
                    </span>
                  </li>
                ))}
              </ol>
            )}
            <Link
              href="/admin?tab=audit"
              className="mt-3 inline-block text-xs text-[var(--dz-accent)] hover:underline"
            >
              Full audit log
            </Link>
          </Section>
        </div>

        <aside className="flex min-w-0 flex-col gap-8">
          <Section title={`Budget · ${semesterLabel(ov.data.semester)}`}>
            {ov.data.budget ? (
              <dl className="space-y-2 text-sm">
                {[
                  ["Allocated", inr(ov.data.budget.allocated)],
                  ["Approved", inr(ov.data.budget.approved)],
                  [
                    "Remaining",
                    inr(ov.data.budget.allocated - ov.data.budget.approved),
                  ],
                  ["Pending requests", inr(ov.data.budget.pending)],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-3">
                    <dt className="text-[var(--dz-muted)]">{k}</dt>
                    <dd className="tabular-nums text-[var(--dz-text)]">{v}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-sm text-[var(--dz-muted)]">
                Budgets are not set up yet.
              </p>
            )}
          </Section>

          <Section title="Clubs by status">
            <dl className="space-y-1.5 text-sm">
              {Object.entries(ov.data.clubs).map(([k, v]) => (
                <div key={k} className="flex justify-between">
                  <dt className="text-[var(--dz-muted)]">
                    {CLUB_STATUS_LABEL[k as ClubStatus] ?? k}
                  </dt>
                  <dd className="tabular-nums text-[var(--dz-text)]">{v}</dd>
                </div>
              ))}
            </dl>
          </Section>

          <Section
            title="Most active clubs (this semester)"
            action={
              <Link
                href="/admin?tab=performance"
                className="text-xs text-[var(--dz-accent)] hover:underline"
              >
                Details
              </Link>
            }
          >
            {top.length === 0 || top.every((c) => !c.events) ? (
              <p className="text-sm text-[var(--dz-muted)]">
                No events held yet this semester.
              </p>
            ) : (
              <ol className="space-y-1.5 text-sm">
                {top.map((c) => (
                  <li key={c.club_id} className="flex justify-between gap-3">
                    <span className="truncate text-[var(--dz-text)]">
                      {c.name}
                    </span>
                    <span className="shrink-0 text-xs tabular-nums text-[var(--dz-muted)]">
                      {c.events} events · {num(c.registrations)} joined
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </Section>
        </aside>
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
          <div className="min-w-0 flex-1 basis-full sm:basis-auto">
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
