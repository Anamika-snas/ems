"use client";
import type React from "react";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useParams, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  ArrowLeft,
  CalendarCheck,
  CalendarRange,
  ChartColumn,
  Radio,
  ExternalLink,
  Pencil,
  LayoutDashboard,
  ReceiptText,
  Trophy,
  SlidersHorizontal,
  Users,
  UsersRound,
} from "lucide-react";
import logger from "@/lib/logger";
import { db } from "@/lib/data/client";
import { Rail, type RailItem } from "@/components/organizer/Rail";
import { AppColumn } from "@/components/shell/AppShell";
import { OverviewSection } from "@/components/organizer/OverviewSection";
import type { WorkspaceEvent } from "@/components/organizer/EventEditSection";
import { LifecycleBanner } from "@/components/organizer/LifecycleBanner";
import { StageBadge } from "@/components/events/StageBadge";
import { useEventLedger } from "@/components/organizer/useEventLedger";
import { eventPhase, PHASE_LABEL } from "@/components/organizer/format";
import { useSessionLoading, useSessionState } from "@/lib/session-state";

// Only the open tab is rendered, so every tab except the default one loads
// on demand. Keeps charts, the QR scanner and the big forms out of the first
// load of this page.
function SectionFallback() {
  return <div className="og-glass min-h-64" aria-busy="true" />;
}
const lazySection = <P extends object>(
  load: () => Promise<React.ComponentType<P>>
) => dynamic(load, { loading: SectionFallback });
const AnalyticsSection = lazySection(() =>
  import("@/components/organizer/AnalyticsSection").then(
    (m) => m.AnalyticsSection
  )
);
const ParticipantsSection = lazySection(() =>
  import("@/components/organizer/ParticipantsSection").then(
    (m) => m.ParticipantsSection
  )
);
const ResultsSection = lazySection(() =>
  import("@/components/organizer/ResultsSection").then((m) => m.ResultsSection)
);
const EventEditSection = lazySection(() =>
  import("@/components/organizer/EventEditSection").then(
    (m) => m.EventEditSection
  )
);
const TeamsSection = lazySection(() =>
  import("@/components/organizer/TeamsSection").then((m) => m.TeamsSection)
);
const StudentsSection = lazySection(() =>
  import("@/components/organizer/StudentsSection").then(
    (m) => m.StudentsSection
  )
);
const LiveSection = lazySection(() =>
  import("@/components/organizer/LiveSection").then((m) => m.LiveSection)
);
const ScheduleSection = lazySection(() =>
  import("@/components/organizer/ScheduleSection").then(
    (m) => m.ScheduleSection
  )
);
const AfterEventPage = lazySection(() =>
  import("@/components/after-event-page").then((m) => m.AfterEventPage)
);

const SECTIONS = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "live", label: "Live", icon: Radio },
  { id: "analytics", label: "Analytics", icon: ChartColumn },
  { id: "participants", label: "Participants", icon: Users },
  { id: "teams", label: "Teams", icon: UsersRound },
  { id: "schedule", label: "Schedule", icon: CalendarRange },
  { id: "results", label: "Results", icon: Trophy },
  { id: "students", label: "Rules & feedback", icon: SlidersHorizontal },
  { id: "event-info", label: "Event info", icon: ReceiptText },
  { id: "after-event", label: "After event", icon: CalendarCheck },
] as const;
type Section = (typeof SECTIONS)[number]["id"];
const isSection = (s: string): s is Section => SECTIONS.some((x) => x.id === s);

const MODE_LABEL: Record<string, string> = {
  in_person: "In-person",
  online: "Online",
  hybrid: "Hybrid",
};

export default function EventWorkspace() {
  const { id: eventId } = useParams<{ id: string }>();
  const router = useRouter();
  const { data: session } = useSession();
  const [section, setSection] = useState<Section>("overview");
  const [event, setEvent] = useSessionState<WorkspaceEvent | null>(
    `workspace:${eventId}`,
    null
  );
  const [loading, setLoading] = useSessionLoading(
    `workspace:${eventId}:loading`,
    true
  );
  // Shown from memory until this visit's own load finishes.
  const [fresh, setFresh] = useState(() => event === null);
  const ledger = useEventLedger(event ? eventId : undefined);

  // Section lives in the URL hash so reloads and back/forward keep it.
  useEffect(() => {
    const sync = () => {
      const h = window.location.hash.slice(1);
      if (isSection(h)) setSection(h);
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [eventId]);

  const go = (s: Section) => {
    setSection(s);
    router.replace(`#${s}`, { scroll: false });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const fetchEvent = useCallback(async () => {
    if (!eventId) return;
    const { data, error } = await db
      .from("events")
      .select("*")
      .eq("id", eventId)
      .maybeSingle();
    if (error) logger.error("[workspace] event load failed:", error.message);
    // A failed refresh keeps what is already showing.
    else setEvent((data as WorkspaceEvent) ?? null);
    setLoading(false);
    setFresh(true);
  }, [eventId, setEvent, setLoading]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchEvent();
  }, [fetchEvent]);

  const isIic = event?.hosted === "iic";
  // IIC events only allow report submission.
  const isTeam =
    event?.participation === "team" || event?.participation === "both";
  const railItems: RailItem[] = (
    isIic
      ? SECTIONS.filter((s) => s.id === "after-event")
      : SECTIONS.filter((s) => s.id !== "teams" || isTeam)
  ).map((s) => ({ ...s, onClick: () => go(s.id) }));
  const active: Section = isIic ? "after-event" : section;

  const back = (
    <Link href="/club" aria-label="Back to your events" className="og-rail-btn">
      <ArrowLeft className="size-[17px]" aria-hidden />
      <span className="og-rail-label">Back</span>
    </Link>
  );

  let body: React.ReactNode;
  if (loading) {
    body = (
      <div className="space-y-4">
        <div className="og-skel h-10 w-64" />
        <div className="og-skel h-72" />
      </div>
    );
  } else if (!event) {
    body = <Notice title="Event not found" text="It may have been deleted." />;
  } else if (event.club_id !== session?.user?.id) {
    // A club's id is its owner's user id; clubs only manage their own events.
    body = (
      <Notice
        title="Not your event"
        text="This event belongs to another club."
      />
    );
  } else {
    const phase = eventPhase(event.start_datetime, event.end_datetime);
    body = (
      <>
        <header className="og-rise mb-6 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="og-h1 truncate">
              {event.name}
              {event.short_name && section === "event-info" && (
                <span className="text-[var(--og-muted)]">
                  : {event.short_name}
                </span>
              )}
            </h1>
            <p className="og-meta">
              <span className="inline-flex items-center gap-1.5">
                <i
                  className={`og-dot og-dot--${phase === "upcoming" ? "soon" : phase}`}
                />
                {PHASE_LABEL[phase]}
              </span>
              <span>{MODE_LABEL[event.event_mode ?? ""] ?? "In-person"}</span>
              <span>{event.event_type === "paid" ? "Paid" : "Free"}</span>
              <StageBadge event={event} />
            </p>
          </div>
          {!isIic && (
            <Link href={`/club/event/${event.id}/edit`} className="og-ghost">
              <Pencil className="size-4" aria-hidden />
              Edit event form
            </Link>
          )}
          {event.status === "approved" && (
            <Link href={`/events/${event.id}`} className="og-ghost">
              <ExternalLink className="size-4" aria-hidden />
              Public page
            </Link>
          )}
        </header>

        {!isIic && <LifecycleBanner event={event} onChanged={fetchEvent} />}

        {ledger.error && (
          <p role="alert" className="og-note og-note--err mb-4">
            {ledger.error}
            <button
              type="button"
              onClick={() => {
                ledger.clearError();
                ledger.reload();
              }}
              className="ml-auto underline"
            >
              Retry
            </button>
          </p>
        )}

        {active === "overview" && (
          <OverviewSection
            ledger={ledger}
            onViewAll={() => go("participants")}
          />
        )}
        {active === "analytics" && <AnalyticsSection ledger={ledger} />}
        {active === "live" && (
          <LiveSection eventId={eventId} eventName={event.name} />
        )}
        {active === "schedule" && <ScheduleSection eventId={eventId} />}
        {active === "teams" && isTeam && <TeamsSection eventId={eventId} />}
        {active === "participants" && (
          <ParticipantsSection ledger={ledger} eventName={event.name} />
        )}
        {active === "students" && <StudentsSection eventId={eventId} />}
        {active === "results" && (
          <ResultsSection
            eventId={eventId}
            eventName={event.name}
            ledger={ledger}
          />
        )}
        {active === "event-info" && (
          <EventEditSection
            key={`${event.id}:${fresh}`}
            event={event}
            onSaved={fetchEvent}
          />
        )}
        {active === "after-event" && (
          <div className="og-glass dz-tokens overflow-clip">
            <AfterEventPage eventId={eventId} />
          </div>
        )}
      </>
    );
  }

  return (
    <>
      {/* Same rail look as the rest of the app, with this event's sections. */}
      <Rail
        items={railItems}
        activeId={active}
        top={back}
        labels
        profileHref="/club/profile"
      />
      <AppColumn>
        <div className="mx-auto w-full max-w-6xl">{body}</div>
      </AppColumn>
    </>
  );
}

function Notice({ title, text }: { title: string; text: string }) {
  return (
    <div className="og-glass mx-auto mt-16 max-w-md p-8 text-center">
      <p className="text-lg font-semibold">{title}</p>
      <p className="og-sub mt-1">{text}</p>
      <Link href="/club" className="og-btn mt-5">
        Back to your events
      </Link>
    </div>
  );
}
