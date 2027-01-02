"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { Plus, Search } from "lucide-react";

import { useClubEvents } from "@/components/club/useClubEvents";
import IICCard from "@/components/club/iic-card";
import IICEventDetailDialog from "@/components/club/iic-event-detail-dialog";
import CalendarTable from "@/components/club/calendar-table";
import type { ClubEvent } from "@/components/club/types";
import { EventPosterCard } from "@/components/organizer/EventPosterCard";
import { Page } from "@/components/shell/Page";
import { ClubNotices } from "@/components/club/ClubNotices";
import { CollegeReports } from "@/components/admin/CollegeReports";

type View = "events" | "iic" | "calendar" | "notices" | "reports";
type When = "active" | "past";

const VIEWS: { id: View; label: string }[] = [
  { id: "events", label: "Your Events" },
  { id: "iic", label: "IIC Activities" },
  { id: "calendar", label: "Report Calendar" },
  { id: "notices", label: "Notices" },
  { id: "reports", label: "Reports" },
];

export default function ClubEventsPage() {
  const { data: session, status: authStatus } = useSession();
  const sessionUserId = session?.user?.id ?? null;

  const {
    iicEvents,
    selfEvents,
    calendarEvents,
    isLoading,
    error,
    addToCalendar,
    removeFromCalendar,
    removeFromCalendarById,
    fetchEvents,
    isEventInCalendar,
  } = useClubEvents(authStatus === "loading" ? null : sessionUserId);

  const ownEvents = selfEvents;
  const eventsLoading = isLoading;

  const [view, setView] = useState<View>("events");
  // ?view=notices (from the Overview shortcuts) opens that section.
  useEffect(() => {
    const v = new URLSearchParams(window.location.search).get("view");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (VIEWS.some((x) => x.id === v)) setView(v as View);
  }, []);
  const [when, setWhen] = useState<When>("active");
  const [query, setQuery] = useState("");
  const [detailOpen, setDetailOpen] = useState(false);
  const [selectedIic, setSelectedIic] = useState<ClubEvent | null>(null);

  const q = query.trim().toLowerCase();
  const matches = (e: ClubEvent) => !q || e.name.toLowerCase().includes(q);

  // Page-load time is precise enough to split active from past.
  const [now] = useState(() => Date.now());
  const shown = useMemo(() => {
    return ownEvents.filter((e) => {
      const ended =
        new Date(e.end_datetime || e.start_datetime).getTime() < now;
      return (when === "past" ? ended : !ended) && matches(e);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownEvents, when, q, now]);

  const shownIic = useMemo(
    () => iicEvents.filter(matches),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [iicEvents, q]
  );

  const viewIic = (event: ClubEvent) => {
    setSelectedIic(event);
    setDetailOpen(true);
  };

  return (
    <Page
      title="My events"
      sub="Your events, IIC activities, notices and reports."
    >
      <div>
        <IICEventDetailDialog
          open={detailOpen}
          onOpenChange={setDetailOpen}
          event={selectedIic}
        />

        {/* Search */}
        <label className="og-search og-rise block max-w-sm">
          <span className="sr-only">Search events</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search"
          />
          <Search className="size-3.5" aria-hidden />
        </label>

        {/* Heading row */}
        <div
          className="og-rise mt-5 flex flex-wrap items-end justify-between gap-3 md:mt-8 md:gap-4"
          style={{ ["--i" as string]: 1 }}
        >
          <div
            role="tablist"
            aria-label="Sections"
            className="flex gap-5 max-md:-mx-[16px] max-md:w-[calc(100%+32px)] max-md:items-center max-md:overflow-x-auto max-md:px-[16px] max-md:[scrollbar-width:none] max-md:[&>button]:min-h-11 max-md:[&>button]:shrink-0 max-md:[&>button]:whitespace-nowrap"
          >
            {VIEWS.map((v) => (
              <button
                key={v.id}
                role="tab"
                type="button"
                aria-selected={view === v.id}
                onClick={() => setView(v.id)}
                className={
                  view === v.id
                    ? "text-lg font-semibold text-[var(--og-text)]"
                    : "text-sm font-medium text-[var(--og-dim)] transition-colors hover:text-[var(--og-muted)]"
                }
              >
                {v.label}
                {v.id === "iic" && iicEvents.length > 0 && (
                  <span className="ml-1.5 text-xs text-[var(--og-violet-2)]">
                    {iicEvents.length}
                  </span>
                )}
              </button>
            ))}
          </div>
          {view === "events" && (
            <div className="og-seg" role="group" aria-label="Show">
              {(["active", "past"] as When[]).map((w) => (
                <button
                  key={w}
                  type="button"
                  aria-pressed={when === w}
                  onClick={() => setWhen(w)}
                >
                  {w === "active" ? "Active" : "Past"}
                </button>
              ))}
            </div>
          )}
        </div>

        {error && (
          <p role="alert" className="og-note og-note--err mt-5">
            {error}
            <button
              type="button"
              onClick={() => fetchEvents()}
              className="ml-auto underline"
            >
              Retry
            </button>
          </p>
        )}

        {/* Your events */}
        {view === "events" && (
          <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {when === "active" && (
              <Link
                href="/club/event/create"
                className="og-create og-rise min-h-16 sm:min-h-[210px]"
                style={{ ["--i" as string]: 2 }}
              >
                <span className="flex items-center gap-3 sm:flex-col">
                  <span className="og-create-plus max-sm:!size-9">
                    <Plus className="size-6" aria-hidden />
                  </span>
                  <span className="text-sm font-medium">Create event</span>
                </span>
              </Link>
            )}
            {eventsLoading
              ? [0, 1, 2].map((i) => (
                  <div key={i} className="og-skel min-h-[210px]" />
                ))
              : shown.map((event, i) => (
                  <div
                    key={event.id}
                    className="og-rise"
                    style={{ ["--i" as string]: i + 3 }}
                  >
                    <EventPosterCard event={event} />
                  </div>
                ))}
            {!eventsLoading && !error && shown.length === 0 && (
              <p className="og-sub col-span-full py-4 md:py-6">
                {q
                  ? `No ${when} events match “${query.trim()}”.`
                  : when === "active"
                    ? "No active events yet. Create one to get started."
                    : "No past events yet."}
              </p>
            )}
          </div>
        )}

        {/* IIC activities */}
        {view === "iic" && (
          <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {isLoading ? (
              [0, 1, 2].map((i) => (
                <div key={i} className="og-skel min-h-[210px]" />
              ))
            ) : error && !shownIic.length ? null : shownIic.length === 0 ? (
              <p className="og-sub col-span-full py-4 md:py-6">
                {q
                  ? "No IIC activities match your search."
                  : "No IIC activities yet."}
              </p>
            ) : (
              shownIic.map((event) => (
                <IICCard
                  key={event.id}
                  event={event}
                  isInCalendar={isEventInCalendar(event.id)}
                  onViewDetails={viewIic}
                  onAddToCalendar={addToCalendar}
                  onRemoveFromCalendar={removeFromCalendar}
                />
              ))
            )}
          </div>
        )}

        {/* Notices to the club's students */}
        {view === "notices" && (
          <ClubNotices
            clubId={sessionUserId}
            events={selfEvents.map((e) => ({ id: e.id, name: e.name }))}
          />
        )}

        {/* Club report: own events' registrations, attendance, winners */}
        {view === "reports" && (
          <div className="og-glass dz-calendar mt-5 p-5 max-md:p-3.5">
            <CollegeReports endpoint="/api/club/reports" />
          </div>
        )}

        {/* Report calendar */}
        {view === "calendar" && (
          <div className="og-glass mt-5 overflow-hidden p-2">
            <CalendarTable
              isLoading={isLoading}
              calendarEvents={calendarEvents}
              onViewEvent={viewIic}
              onRemoveFromCalendar={removeFromCalendarById}
            />
          </div>
        )}
      </div>
    </Page>
  );
}
