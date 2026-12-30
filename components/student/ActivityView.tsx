"use client";

import type React from "react";
import { Printer } from "lucide-react";
import type { ActivityProfile } from "@/app/api/me/activity/route";
import { day, useApi } from "@/components/admin/kit";
import { positionLabel } from "@/lib/certificates";
import { categoryLabel } from "@/lib/events/lifecycle";
import { yearLabel } from "./ProfileView";

/**
 * The student's participation record. "Save as PDF" prints this page: the
 * print rules below leave only the record, black on white, on A4.
 */
export function ActivityView() {
  const { data, error, reload } = useApi<ActivityProfile>("/api/me/activity");
  if (error && !data)
    return (
      <p role="alert" className="og-note og-note--err mx-auto w-full max-w-7xl">
        {error}
        <button type="button" onClick={reload} className="ml-auto underline">
          Retry
        </button>
      </p>
    );
  if (!data) return <div className="og-skel mx-auto h-96 w-full max-w-7xl" />;
  const s = data.student;

  return (
    <div className="activity-record mx-auto w-full max-w-7xl">
      <style>{`
        @page { size: A4; margin: 16mm; }
        @media print {
          body * { visibility: hidden; }
          .activity-record, .activity-record * {
            visibility: visible;
            color: #111 !important;
            border-color: #bbb !important;
          }
          .activity-record { position: absolute; inset: 0 auto auto 0; width: 100%; max-width: none; }
          .activity-record .no-print { display: none; }
          .activity-record section { break-inside: auto; }
          .activity-record li { break-inside: avoid; }
          html, body { background: #fff !important; }
        }
      `}</style>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="og-h1">Activity profile</h1>
          <p className="mt-2 text-lg font-semibold">{s.name}</p>
          <p className="og-sub">
            {[
              s.roll_no,
              s.department || s.branch,
              yearLabel(s.year_of_study),
              s.email,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <button
          type="button"
          className="og-btn no-print"
          onClick={() => window.print()}
        >
          <Printer className="size-4" aria-hidden />
          Save as PDF
        </button>
      </header>
      <p className="og-sub mt-4 text-xs">
        From attendance, results and club records in EMS, as of{" "}
        {day(new Date().toISOString())}.
      </p>

      <div className="mt-6 grid gap-4 lg:grid-cols-2 print:block print:space-y-8">
        <List
          title="Events attended"
          items={data.attended}
          empty="Events show here once the organizers check you in."
          row={(e) => [
            e.name,
            [e.club, categoryLabel(e.category)].filter(Boolean).join(" · "),
            day(e.date),
          ]}
        />
        <List
          title="Competitions"
          items={data.competitions}
          row={(e) => [e.name, e.club, day(e.date)]}
        />
        <List
          title="Awards"
          items={data.awards}
          row={(e) => [
            `${positionLabel(e.position) || "Winner"}, ${e.name}`,
            [e.club, e.prize].filter(Boolean).join(" · "),
            day(e.date),
          ]}
        />
        <List
          title="Certificates"
          items={data.certificates}
          row={(c) => [
            `${c.kind === "winner" ? "Achievement" : "Participation"}, ${c.event}`,
            c.serial,
            day(c.issued_at),
          ]}
        />
        <List
          title="Clubs"
          items={data.clubs}
          row={(c) => [c.name, c.role, `Since ${day(c.since)}`]}
        />
        <List
          title="Volunteering"
          items={data.volunteering}
          row={(v) => [v.name, v.duty || v.club, day(v.date)]}
        />
        <List
          title="Leadership"
          items={data.leadership}
          row={(l) => [l.title, l.where, day(l.date)]}
        />
      </div>
    </div>
  );
}

function List<T>({
  title,
  items,
  row,
  empty = "None yet.",
}: {
  title: string;
  items: T[];
  row: (item: T) => [React.ReactNode, React.ReactNode, React.ReactNode];
  empty?: string;
}) {
  return (
    <section
      aria-label={title}
      className="og-paper min-w-0 p-5 print:border-0 print:p-0"
    >
      <h2 className="flex items-baseline gap-2 border-b border-[var(--og-line-strong)] pb-2 text-base font-semibold">
        {title}
        <span className="text-sm font-normal tabular-nums text-[var(--og-muted)]">
          {items.length}
        </span>
      </h2>
      {items.length === 0 ? (
        <p className="og-sub mt-2">{empty}</p>
      ) : (
        <ul className="divide-y divide-[var(--og-line)]">
          {items.map((it, i) => {
            const [main, sub, date] = row(it);
            return (
              <li
                key={i}
                className="flex items-baseline justify-between gap-4 py-2 text-sm"
              >
                <span className="min-w-0">
                  <span className="font-medium">{main}</span>
                  {sub && (
                    <span className="block text-xs text-[var(--og-muted)]">
                      {sub}
                    </span>
                  )}
                </span>
                <span className="shrink-0 text-xs tabular-nums text-[var(--og-muted)]">
                  {date}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
