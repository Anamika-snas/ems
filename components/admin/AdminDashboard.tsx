"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import type { AdminDashboard as Data } from "@/types/api";
import { STAGE_LABEL, categoryLabel, type Stage } from "@/lib/events/lifecycle";
import { StageBadge } from "@/components/events/StageBadge";
import { CategoryBadge } from "@/components/events/CategoryBadge";
import { formatINR } from "@/components/organizer/format";
import { useSessionState } from "@/lib/session-state";

const STAGE_ORDER: Stage[] = [
  "draft",
  "submitted",
  "under_review",
  "rejected",
  "approved",
  "registration_open",
  "registration_closed",
  "ongoing",
  "completed",
  "results_published",
  "archived",
];

/** College-wide numbers and what needs the admin's attention. */
export function AdminDashboard() {
  const [data, setData] = useSessionState<Data | null>("admin:dashboard", null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/admin/dashboard", { cache: "no-store" })
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j?.error ?? "Couldn't load the dashboard.");
        setData(j.data as Data);
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [setData]);

  if (error && !data)
    return (
      <p role="alert" className="text-sm text-[var(--dz-err)]">
        {error}
      </p>
    );
  if (!data)
    return (
      <p className="flex items-center gap-2 text-sm text-[var(--dz-muted)]">
        <Loader2 className="size-4 animate-spin" aria-hidden /> Loading…
      </p>
    );

  const tiles: [string, string | number, string?][] = [
    ["Waiting for review", data.toReview, "/admin?tab=approvals"],
    ["Results to publish", data.resultsWaiting, "/admin?tab=events"],
    ["Events", data.events, "/admin?tab=events"],
    ["Active clubs", data.clubs, "/admin?tab=clubs"],
    ["Students", data.students, "/admin?tab=students"],
    ["Registrations", data.registrations, "/admin?tab=registrations"],
    ["Registrations, last 30 days", data.registrations30d],
    ["Fees collected", formatINR(data.feesInr)],
  ];
  const maxCat = Math.max(1, ...data.byCategory.map((c) => c.events));

  return (
    <div className="grid grid-cols-1 gap-6">
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map(([label, value, href]) => {
          const body = (
            <>
              <p className="text-xs text-[var(--dz-muted)]">{label}</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-[var(--dz-text)]">
                {value}
              </p>
            </>
          );
          return (
            <li key={label}>
              {href ? (
                <Link
                  href={href}
                  className="block rounded-xl border border-[var(--dz-border)] bg-[var(--dz-surface-1)] p-4 hover:border-[var(--dz-border-strong)]"
                >
                  {body}
                </Link>
              ) : (
                <div className="rounded-xl border border-[var(--dz-border)] bg-[var(--dz-surface-1)] p-4">
                  {body}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-[var(--dz-border)] p-4">
          <h2 className="mb-3 text-sm font-semibold">Events by stage</h2>
          <ul className="grid gap-2">
            {STAGE_ORDER.filter((s) => data.byStage[s]).map((s) => (
              <li key={s} className="flex items-center justify-between gap-3">
                <StageBadge stage={s} />
                <span className="text-sm tabular-nums text-[var(--dz-muted)]">
                  {data.byStage[s]}
                  <span className="sr-only"> {STAGE_LABEL[s]}</span>
                </span>
              </li>
            ))}
            {!Object.keys(data.byStage).length && (
              <li className="text-sm text-[var(--dz-muted)]">No events yet.</li>
            )}
          </ul>
        </section>

        <section className="rounded-xl border border-[var(--dz-border)] p-4">
          <h2 className="mb-3 text-sm font-semibold">Events by category</h2>
          <ul className="grid gap-2">
            {data.byCategory.map((c) => (
              <li
                key={c.category}
                className="grid grid-cols-[130px_1fr_32px] items-center gap-3 text-sm"
              >
                <span className="truncate text-[var(--dz-muted)]">
                  {c.category === "uncategorised"
                    ? "No category"
                    : categoryLabel(c.category)}
                </span>
                <span className="h-2 overflow-hidden rounded-full bg-[var(--dz-surface-3)]">
                  <span
                    className="block h-full rounded-full bg-[var(--dz-accent)]"
                    style={{ width: `${(c.events / maxCat) * 100}%` }}
                  />
                </span>
                <span className="text-right tabular-nums">{c.events}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="rounded-xl border border-[var(--dz-border)] p-4">
        <h2 className="mb-3 text-sm font-semibold">Coming up</h2>
        {data.upcoming.length === 0 ? (
          <p className="text-sm text-[var(--dz-muted)]">
            No upcoming live events.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--dz-border)]">
            {data.upcoming.map((e) => (
              <li
                key={e.id}
                className="flex flex-wrap items-center gap-3 py-2 text-sm"
              >
                <CategoryBadge category={e.category} />
                <Link
                  href={`/events/${e.id}`}
                  className="min-w-0 flex-1 truncate font-medium hover:underline"
                >
                  {e.name}
                </Link>
                <span className="text-[var(--dz-muted)]">
                  {e.club_name ?? "Institution"}
                </span>
                <span className="tabular-nums text-[var(--dz-muted)]">
                  {e.start_datetime
                    ? new Date(e.start_datetime).toLocaleString("en-IN", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })
                    : "TBA"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
