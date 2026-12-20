"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { EventList } from "@/components/admin/AdminHome";
import {
  Alert,
  Loading,
  Section,
  Stats,
  num,
  useApi,
} from "@/components/admin/kit";
import type { OversightEvent } from "@/lib/admin/oversight";

// Only the open tab renders, so the other four load on demand.
const tabFallback = () => <div className="min-h-64" aria-busy="true" />;
const ClubPerformance = dynamic(
  () =>
    import("@/components/admin/ClubPerformance").then((m) => m.ClubPerformance),
  { loading: tabFallback }
);
const EventCalendarAdmin = dynamic(
  () =>
    import("@/components/admin/EventCalendarAdmin").then(
      (m) => m.EventCalendarAdmin
    ),
  { loading: tabFallback }
);
const LiveMonitoring = dynamic(
  () =>
    import("@/components/admin/LiveMonitoring").then((m) => m.LiveMonitoring),
  { loading: tabFallback }
);
const SemesterReviews = dynamic(
  () =>
    import("@/components/admin/SemesterReviews").then((m) => m.SemesterReviews),
  { loading: tabFallback }
);

type Monitor = {
  totals: {
    events: number;
    ongoing: number;
    upcoming: number;
    pending: number;
    registrations: number;
    attendance: number;
  };
  pending: OversightEvent[];
  upcoming: OversightEvent[];
};

const TABS = [
  ["overview", "Overview"],
  ["monitoring", "Live events"],
  ["calendar", "Calendar"],
  ["performance", "Performance"],
  ["reviews", "Semester reports"],
] as const;
type Tab = (typeof TABS)[number][0];

/**
 * Faculty coordinator portal: the clubs assigned to this faculty member,
 * read only. Every number comes from the same oversight APIs as the admin
 * console, which only return this faculty member's clubs.
 */
export default function FacultyPage() {
  const [tab, setTab] = useState<Tab>("overview");
  const mon = useApi<Monitor>("/api/oversight/monitor");

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="text-ui font-medium text-[var(--dz-accent)]">
          Faculty coordinator
        </p>
        <h1 className="mt-1 text-2xl font-semibold leading-tight tracking-[-0.02em] sm:text-[28px]">
          My clubs
        </h1>
        <p className="mt-1.5 text-sm text-[var(--dz-muted)]">
          Events, numbers and reports of the clubs the college assigned to you.
          Approvals stay with the college admin.
        </p>
      </div>
      <div
        role="tablist"
        aria-label="Sections"
        className="flex flex-wrap gap-1"
      >
        {TABS.map(([k, l]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={`h-9 rounded-md px-3 text-sm ${tab === k ? "bg-[var(--dz-surface-3)] text-[var(--dz-text)]" : "text-[var(--dz-muted)] hover:bg-[var(--dz-surface-1)]"}`}
          >
            {l}
          </button>
        ))}
      </div>
      <section className="dz-panel dz-calendar rounded-2xl p-5 text-ui max-md:p-3.5">
        {tab === "overview" &&
          (mon.error ? (
            <Alert>{mon.error}</Alert>
          ) : !mon.data ? (
            <Loading />
          ) : mon.data.totals.events + mon.data.pending.length === 0 &&
            mon.data.upcoming.length === 0 ? (
            <p className="text-sm text-[var(--dz-muted)]">
              No clubs are assigned to you yet, or they have no events. The
              college admin assigns coordinators.
            </p>
          ) : (
            <div className="flex flex-col gap-8">
              <Stats
                items={[
                  { label: "Events", value: num(mon.data.totals.events) },
                  { label: "Ongoing", value: num(mon.data.totals.ongoing) },
                  { label: "Upcoming", value: num(mon.data.totals.upcoming) },
                  {
                    label: "Waiting for approval",
                    value: num(mon.data.totals.pending),
                  },
                  {
                    label: "Registrations",
                    value: num(mon.data.totals.registrations),
                  },
                  {
                    label: "Checked in",
                    value: num(mon.data.totals.attendance),
                  },
                ]}
              />
              <Section title="Waiting for the college's approval">
                <EventList events={mon.data.pending} empty="Nothing waiting." />
              </Section>
              <Section title="Coming up (14 days)">
                <EventList
                  events={mon.data.upcoming}
                  empty="Nothing scheduled."
                />
              </Section>
            </div>
          ))}
        {tab === "monitoring" && <LiveMonitoring />}
        {tab === "calendar" && <EventCalendarAdmin readOnly />}
        {tab === "performance" && <ClubPerformance />}
        {tab === "reviews" && <SemesterReviews canDecide={false} />}
      </section>
    </div>
  );
}
