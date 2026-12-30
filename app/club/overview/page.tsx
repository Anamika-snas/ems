"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Award,
  CalendarPlus,
  LayoutTemplate,
  Megaphone,
  Users,
} from "lucide-react";
import { clubApi, shortDate } from "@/components/club/clubApi";
import { useSessionState } from "@/lib/session-state";

type Overview = {
  events: {
    total: number;
    upcoming: number;
    ongoing: number;
    completed: number;
    pending: number;
    drafts: number;
    rejected: number;
  };
  registrations: { total: number; confirmed: number; waitlist: number };
  members: number | null;
  recent: {
    registrations: {
      name: string;
      event: string;
      event_id: string;
      at: string;
      status: string;
    }[];
    events: { id: string; name: string; status: string; at: string }[];
  };
};

const STATUS: Record<string, [string, string]> = {
  draft: ["Draft", ""],
  pending_approval: ["Waiting for approval", "og-pill--warn"],
  under_review: ["Under review", "og-pill--warn"],
  approved: ["Approved", "og-pill--ok"],
  rejected: ["Changes needed", "og-pill--bad"],
};

const REG: Record<string, [string, string]> = {
  approved: ["Confirmed", "og-pill--ok"],
  pending: ["Pending", "og-pill--warn"],
  rejected: ["Rejected", "og-pill--bad"],
  waitlist: ["Waitlist", "og-pill--wait"],
};

/** Club dashboard home: counts from records, latest activity, shortcuts. */
export default function ClubOverviewPage() {
  const [data, setData] = useSessionState<Overview | null>(
    "club:overview",
    null
  );
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    clubApi<Overview>("/api/club/overview")
      .then(setData)
      .catch((e: Error) => setError(e.message));
  }, [setData]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(load, [load]);

  const tiles: [string, number | null | undefined, string?][] = [
    ["Total events", data?.events.total],
    ["Upcoming", data && data.events.upcoming + data.events.ongoing],
    ["Completed", data?.events.completed],
    ["Waiting for approval", data?.events.pending],
    [
      "Registrations",
      data?.registrations.total,
      data ? `${data.registrations.confirmed} confirmed` : undefined,
    ],
    [
      "Members",
      data ? data.members : undefined,
      data?.members === null ? "Needs database update" : undefined,
    ],
  ];

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.02em]">
            Overview
          </h1>
          <p className="mt-1 text-sm text-[var(--og-muted)]">
            Your club at a glance. Counts come from your events and
            registrations.
          </p>
        </div>
        <Link href="/club/event/create" className="og-btn h-10 px-4">
          <CalendarPlus className="size-4" aria-hidden />
          Create event
        </Link>
      </div>

      {error ? (
        <div className="og-note og-note--info flex items-center justify-between gap-3 p-4 text-sm">
          {error}
          <button type="button" className="og-ghost h-9 px-3" onClick={load}>
            Try again
          </button>
        </div>
      ) : (
        <dl className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {tiles.map(([label, n, sub]) => (
            <div key={label} className="og-paper rounded-xl p-4">
              <dt className="text-xs text-[var(--og-paper-muted)]">{label}</dt>
              <dd className="mt-1.5 text-2xl font-semibold tabular-nums">
                {n === undefined ? (
                  <span className="inline-block h-7 w-10 animate-pulse rounded bg-white/5" />
                ) : n === null ? (
                  "—"
                ) : (
                  n
                )}
              </dd>
              {sub && (
                <dd className="mt-0.5 text-xs text-[var(--og-paper-muted)]">
                  {sub}
                </dd>
              )}
            </div>
          ))}
        </dl>
      )}

      {data && (data.events.rejected > 0 || data.events.drafts > 0) && (
        <p className="text-sm text-[var(--og-muted)]">
          {data.events.rejected > 0 && (
            <>
              <strong className="text-[var(--og-text)]">
                {data.events.rejected}
              </strong>{" "}
              event{data.events.rejected === 1 ? "" : "s"} sent back with
              feedback.{" "}
            </>
          )}
          {data.events.drafts > 0 && (
            <>
              <strong className="text-[var(--og-text)]">
                {data.events.drafts}
              </strong>{" "}
              draft{data.events.drafts === 1 ? "" : "s"} not yet submitted.{" "}
            </>
          )}
          <Link href="/club" className="underline underline-offset-4">
            Open My events
          </Link>
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="og-paper overflow-hidden rounded-xl">
          <h2 className="border-b border-[var(--og-paper-line)] px-4 py-3 text-sm font-semibold">
            Latest registrations
          </h2>
          {!data ? (
            <div className="h-40 animate-pulse" />
          ) : data.recent.registrations.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-[var(--og-paper-muted)]">
              No registrations yet.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--og-paper-line)] text-sm">
              {data.recent.registrations.map((r, i) => {
                const [label, tone] = REG[r.status] ?? [r.status, ""];
                return (
                  <li key={i} className="flex items-center gap-3 px-4 py-2.5">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">
                        {r.name}
                      </span>
                      <Link
                        href={`/club/event/${r.event_id}#participants`}
                        className="block truncate text-xs text-[var(--og-paper-muted)] hover:underline"
                      >
                        {r.event}
                      </Link>
                    </span>
                    <span className={`og-pill ${tone}`}>{label}</span>
                    <span className="w-24 shrink-0 text-right text-xs text-[var(--og-paper-muted)]">
                      {shortDate(r.at)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="og-paper overflow-hidden rounded-xl">
          <h2 className="border-b border-[var(--og-paper-line)] px-4 py-3 text-sm font-semibold">
            Recently changed events
          </h2>
          {!data ? (
            <div className="h-40 animate-pulse" />
          ) : data.recent.events.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-[var(--og-paper-muted)]">
              No events yet.{" "}
              <Link
                href="/club/event/create"
                className="underline underline-offset-4"
              >
                Create your first
              </Link>
              .
            </p>
          ) : (
            <ul className="divide-y divide-[var(--og-paper-line)] text-sm">
              {data.recent.events.map((e) => {
                const [label, tone] = STATUS[e.status] ?? [e.status, ""];
                return (
                  <li key={e.id}>
                    <Link
                      href={`/club/event/${e.id}`}
                      className="flex items-center gap-3 px-4 py-2.5 hover:bg-white/[0.02]"
                    >
                      <span className="min-w-0 flex-1 truncate font-medium">
                        {e.name}
                      </span>
                      <span className={`og-pill ${tone}`}>{label}</span>
                      <span className="w-24 shrink-0 text-right text-xs text-[var(--og-paper-muted)]">
                        {shortDate(e.at)}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <section>
        <h2 className="mb-3 text-sm font-semibold">Manage</h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(
            [
              ["/club/members", Users, "Members", "Who joined, roles, export"],
              [
                "/club/certificates",
                Award,
                "Certificates",
                "Generate, preview, publish",
              ],
              [
                "/club/club-page",
                LayoutTemplate,
                "Club page",
                "Profile, team, achievements, gallery",
              ],
              [
                "/club?view=notices",
                Megaphone,
                "Announcements",
                "Notices to students",
              ],
            ] as const
          ).map(([href, Icon, title, sub]) => (
            <li key={href}>
              <Link
                href={href}
                className="og-paper flex h-full items-start gap-3 rounded-xl p-4 transition-colors hover:border-white/15"
              >
                <Icon
                  className="mt-0.5 size-4 shrink-0 text-[var(--og-violet-2)]"
                  aria-hidden
                />
                <span>
                  <span className="block text-sm font-medium">{title}</span>
                  <span className="block text-xs text-[var(--og-paper-muted)]">
                    {sub}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
