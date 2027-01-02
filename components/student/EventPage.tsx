"use client";

import { isScheduled, liveFilter } from "@/lib/events/visibility";
import type React from "react";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CalendarClock,
  ChevronRight,
  Globe,
  Mail,
  Ticket,
  User,
  Users,
  Video,
  Zap,
} from "lucide-react";
import logger from "@/lib/logger";
import { supabase } from "@/lib/supabase/browserClient";
import {
  clubLogo,
  eventBlurb,
  toDiscoverEvents,
  EVENT_FIELDS,
  type DiscoverEvent,
} from "@/components/discover/types";
import { allowsTeams, categoryBadge } from "@/lib/events/lifecycle";
import { fetchMyRole, toUserRole } from "@/components/discover/useUserRole";
import { Footer } from "./Footer";
import { Carousel } from "./Carousel";
import { useRegistration } from "./useRegistration";
import { SafeImg } from "./SafeImg";
import { Poster, bannerFor } from "./Poster";
import { usePosterPaletteState } from "./usePosterPalette";
import { useEventAmbience } from "./event-ambience";
import { skyThemeOf } from "@/lib/events/sky-themes";
import { distinctSquare } from "@/lib/events/posters";
import { CardActionButton } from "./RegistrationCard";
import { EventRail } from "./EventRail";
import { registrationState } from "./registration-state";
import type { Palette } from "@/lib/utils/palette";
import { EventSchedule } from "./EventSchedule";
import { CheckinPass } from "./CheckinPass";
import { EventWinners } from "./EventWinners";
import { FeedbackPanel } from "./FeedbackPanel";
import { TeamPanel } from "./TeamPanel";
import {
  StudentDetailsForm,
  detailsFrom,
  detailsProblem,
  type DetailsInput,
} from "./StudentDetailsForm";
import { useSession } from "next-auth/react";
import {
  hasSessionState,
  useSessionLoading,
  useSessionState,
} from "@/lib/session-state";

type EventDetail = {
  id: string;
  name: string;
  description: string | null;
  additional_details: string | null;
  start_datetime: string;
  end_datetime: string | null;
  event_type: string | null;
  status: string | null;
  venue: string | null;
  city: string | null;
  banners: Record<string, string> | null;
  /** The club's colour pick is in `theme_colors.sky` (lib/events/sky-themes). */
  theme_colors?: Record<string, string> | null;
  club_id: string | null;
  website?: string | null;
  // Lifecycle migration fields (may be missing on older databases).
  category?: string | null;
  event_mode?: string | null;
  participation?: string | null;
  team_min?: number | null;
  team_max?: number | null;
  max_participants?: number | null;
  registration_fee?: number | null;
  registration_opens_at?: string | null;
  registration_closes_at?: string | null;
  publish_at?: string | null;
  eligible_years?: number[] | null;
  eligible_branches?: string[] | null;
  rules?: string | null;
  prizes?: string | null;
  contact_name?: string | null;
  contact_email?: string | null;
  contact_phone?: string | null;
  clubs: {
    name: string;
    avatar_url: string | null;
    about: string | null;
  } | null;
};

// Edge colours per pass, top tier first (platinum → gold → silver → …).
// Tier 1 and 3 come from theme tokens so they read on light and dark.
const TIERS = [
  "var(--st-tier-1)",
  "#f5b544",
  "var(--st-tier-3)",
  "#a78bfa",
  "#38bdf8",
  "#f472b6",
];
const timeFmt = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
});
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const inr = (n: number) =>
  n === 0
    ? "Free"
    : `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

export function EventPage({ eventId }: { eventId: string }) {
  const [event, setEvent] = useSessionState<EventDetail | null>(
    `event:${eventId}`,
    null
  );
  const [past, setPast] = useSessionState<DiscoverEvent[]>(
    `event:${eventId}:past`,
    []
  );
  const [loading, setLoading] = useSessionLoading(
    `event:${eventId}:loading`,
    true
  );
  const [failed, setFailed] = useState(false);
  // Why there is no page, for someone who registered ("X was cancelled").
  const [cancelledNote, setCancelledNote] = useState<string | null>(null);
  // Only students register; clubs, faculty and the admin just view.
  // null until known; guests count as students (they see "Log in").
  const [viewerIsStudent, setViewerIsStudent] = useSessionState<boolean | null>(
    "viewer-is-student",
    null
  );
  const { status: sessionStatus } = useSession();
  useEffect(() => {
    if (sessionStatus === "loading") return;
    // A guest has no role to ask for.
    if (sessionStatus === "unauthenticated") {
      setViewerIsStudent(true);
      return;
    }
    fetchMyRole().then(({ role, error }) => {
      setViewerIsStudent(
        error ? false : !role || toUserRole(role) === "student"
      );
    });
  }, [sessionStatus, setViewerIsStudent]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // A mistyped address can't be an event; the database would only answer
      // with an error that reads like a connection problem.
      if (!UUID.test(eventId)) {
        setEvent(null);
        setLoading(false);
        return;
      }
      const { data, error } = await supabase
        .from("events")
        .select("*, clubs(name, avatar_url, about)")
        .eq("id", eventId)
        .maybeSingle();
      if (cancelled) return;
      if (error) logger.error("[event page] load failed:", error.message);
      // A failed refresh keeps the page that is already showing.
      if (error && hasSessionState(`event:${eventId}`)) return;
      setFailed(!!error);
      if (!data && !error) {
        const res = await fetch(`/api/events/${eventId}/registration`).catch(
          () => null
        );
        const said = res?.status === 410 ? await res.json() : null;
        if (cancelled) return;
        setCancelledNote(said?.error ?? null);
      }
      // Approved but not live yet: same as not found for the public.
      setEvent(data && !isScheduled(data) ? (data as EventDetail) : null);
      setLoading(false);
      if (data?.club_id) {
        const { data: more } = await supabase
          .from("events")
          .select(EVENT_FIELDS)
          .eq("club_id", data.club_id)
          .eq("status", "approved")
          .or(liveFilter())
          .neq("id", eventId)
          .lt("start_datetime", new Date().toISOString())
          .order("start_datetime", { ascending: false })
          .limit(8);
        // Started is not past: leave out events that are still running.
        if (!cancelled)
          setPast(
            toDiscoverEvents(more).filter(
              (e) =>
                Date.parse(e.end_datetime ?? e.start_datetime ?? "") <
                Date.now()
            )
          );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [eventId, setEvent, setLoading, setPast]);

  // The colours of the sky and the cards: the club's own pick if it made
  // one, else the poster's (seeded fallback until the poster is read).
  const skyTheme = event ? skyThemeOf(event.theme_colors) : null;
  const poster = usePosterPaletteState(
    event && !skyTheme ? bannerFor(event, "16:9") : null,
    event?.id ?? eventId
  );
  const palette = skyTheme ? skyTheme.palette : poster.palette;
  const settled = skyTheme ? true : poster.settled;
  // The sky behind the page, the top bar and the sidebar: on while this
  // event is open, off again when the page goes.
  useEventAmbience(event ? event.id : null, palette, settled, !!skyTheme);

  if (loading) {
    return (
      <>
        <div className="mx-auto mt-14 grid w-[min(980px,calc(100%-32px))] gap-6 max-md:mt-0 max-md:w-full max-md:gap-4 md:grid-cols-[1fr_280px]">
          <div className="space-y-4">
            <div className="og-skel h-16 w-2/3" />
            <div className="og-skel h-40" />
          </div>
          <div className="og-skel aspect-square max-md:order-first max-md:aspect-video" />
        </div>
      </>
    );
  }

  if (!event) {
    return (
      <>
        <div className="og-glass mx-auto mt-24 max-w-md p-8 text-center max-md:mt-10">
          <p className="text-lg font-semibold">
            {cancelledNote ??
              (failed ? "This event didn't load" : "Event not found")}
          </p>
          <p className="og-sub mt-1">
            {cancelledNote
              ? "You don't need to do anything. Your registration no longer applies."
              : failed
                ? "Check your connection and reload the page."
                : "It may have been removed or unpublished."}
          </p>
          <Link href="/events" className="og-btn mt-5">
            <ArrowLeft className="size-4" aria-hidden /> All events
          </Link>
        </div>
      </>
    );
  }

  return (
    <EventBody
      event={event}
      past={past}
      palette={palette}
      viewerIsStudent={viewerIsStudent}
    />
  );
}

const DAY = 86_400_000;
const dayMonthFmt = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
});
const dayMonthYearFmt = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

/** "22 Feb – 12 Mar 2027". */
function dateRange(start: string, end: string | null) {
  const s = new Date(start);
  const e = end ? new Date(end) : s;
  if (s.toDateString() === e.toDateString()) return dayMonthYearFmt.format(s);
  const same = s.getFullYear() === e.getFullYear();
  return `${(same ? dayMonthFmt : dayMonthYearFmt).format(s)} – ${dayMonthYearFmt.format(e)}`;
}
const dayTimeFmt = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

/** "In 3 days", "Tomorrow", "Today"… for an upcoming moment. */
function untilLabel(at: Date, now: number, lead: string) {
  const days = Math.ceil((at.getTime() - now) / DAY);
  if (days <= 0) return null;
  if (days === 1) return `${lead} tomorrow`;
  return `${lead} ${days} days`;
}

/** Google Calendar "add event" link for this event. */
function calendarLink(
  name: string,
  start: Date,
  end: Date | null,
  place: string,
  url: string
) {
  const f = (d: Date) =>
    d
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}/, "");
  const to = end ?? new Date(start.getTime() + 3_600_000);
  const q = new URLSearchParams({
    action: "TEMPLATE",
    text: name,
    dates: `${f(start)}/${f(to)}`,
    details: url,
    location: place,
  });
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}

function EventBody({
  event,
  past,
  palette,
  viewerIsStudent,
}: {
  event: EventDetail;
  past: DiscoverEvent[];
  palette: Palette;
  viewerIsStudent: boolean | null;
}) {
  const [copied, setCopied] = useState(false);
  const [now] = useState(() => Date.now());
  const student = viewerIsStudent === true;
  // Only students register; the rest of the page is the same for everyone.
  const r = useRegistration(
    student ? event.id : "",
    event.status,
    event.end_datetime ?? event.start_datetime
  );
  const chosen = r.chosen;
  // Registration form (college details), opened by Register.
  const [details, setDetails] = useState<DetailsInput | null>(null);
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const openForm = () => {
    setDetailsError(null);
    setDetails(detailsFrom(r.info?.profile ?? null));
    setTimeout(
      () =>
        document.getElementById("reg-form")?.scrollIntoView({
          behavior: "smooth",
          // Taller than a phone: centred, its first fields sit off-screen.
          block: matchMedia("(max-width: 767px)").matches ? "start" : "center",
        }),
      50
    );
  };
  const confirm = async () => {
    if (!details) return;
    const problem = detailsProblem(details);
    if (problem) {
      setDetailsError(problem);
      return;
    }
    setDetailsError(null);
    if (await r.register(details)) setDetails(null);
  };
  // "team": teams only. "both": solo register button and the team panel.
  const team = event.participation === "team";
  const teamsToo = allowsTeams(event.participation);
  const { data: session } = useSession();
  // Team events: seat cap counts teams (checked by the team API).
  const teamBlock =
    r.blocked && r.blocked.code !== "full" ? r.blocked.reason : null;
  const callback = `/login?callbackUrl=${encodeURIComponent(`/events/${event.id}`)}`;
  const fee = Number(event.registration_fee) || 0;
  const price = chosen?.price ?? fee;
  const state = registrationState({
    team,
    busy: r.busy,
    cancelling: r.cancelling,
    actionError: r.actionError,
    reg: r.reg,
    ended: r.ended,
    open: r.open,
    signedIn: r.signedIn,
    blocked: r.blocked,
    full: r.full,
    price,
    isPaid: event.event_type === "paid",
    teamBlock,
    loginHref: callback,
  });

  const start = new Date(event.start_datetime);
  const end = event.end_datetime ? new Date(event.end_datetime) : null;
  const place = [event.venue, event.city].filter(Boolean).join(", ");
  const logo =
    event.clubs?.avatar_url ||
    (event.clubs ? clubLogo(event.clubs.name) : undefined);
  const about =
    eventBlurb(event) ?? eventBlurb({ description: event.additional_details });
  const tag = categoryBadge(event.category);
  const aboutText = about ?? "The organizers haven't added a description yet.";
  // The club's own square poster, shown in full next to the description.
  const squarePoster = distinctSquare(event.banners);

  // Seats: the chosen pass, or the event's own cap.
  const left = r.passes.length ? (chosen?.remaining ?? null) : r.seatsLeft;
  const limit = r.info?.capacity.limit ?? null;
  const seats =
    student && left != null
      ? {
          left,
          limit,
          low: left <= Math.max(3, Math.ceil((limit ?? 0) * 0.1)),
        }
      : null;

  const closes = new Date(event.registration_closes_at ?? event.start_datetime);
  const showDeadline =
    student &&
    !r.reg &&
    (state.key === "open" || state.key === "signin" || state.key === "soldout");
  const deadline =
    showDeadline && closes.getTime() > now
      ? {
          title: untilLabel(closes, now, "Closes in") ?? "Closes today",
          when: dayTimeFmt.format(closes),
        }
      : null;

  const timeLabel = `From ${timeFmt.format(start)}${
    end && start.toDateString() === end.toDateString()
      ? ` to ${timeFmt.format(end)}`
      : ""
  }`;

  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: event.name, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // dismissed / blocked
    }
  };

  const showPasses =
    student && (r.passes.length > 0 || !!details || teamsToo || !!r.loadError);

  const register = (
    <CardActionButton
      action={state.action}
      onRegister={openForm}
      disabled={r.busy || (r.passes.length > 0 && !r.selected && !r.full)}
    />
  );
  // Phones and tablets: until you register, the button stays at the bottom of
  // the screen instead of in the card, which scrolls away.
  const docked = showDeadline && !!r.info && !details;

  return (
    <div className="relative flex flex-1 flex-col">
      <article className="st-evt relative z-10 mx-auto mt-4 w-[min(1160px,100%)] max-md:mt-0">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-[14px] lg:grid-cols-[minmax(0,1fr)_minmax(300px,424px)] lg:items-start lg:gap-9">
          {/* Left column: breadcrumb, title, about, participation */}
          <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-[18px]">
            <nav
              aria-label="Breadcrumb"
              className="st-ev-crumb order-2 hidden lg:order-none lg:flex"
            >
              <Link href="/events">Events</Link>
              <ChevronRight aria-hidden />
              <span aria-current="page">Event details</span>
            </nav>

            <header className="st-ev-title order-2 lg:order-none">
              {tag && (
                <span className="st-ev-tag" title={event.category ?? undefined}>
                  <Zap aria-hidden />
                  {tag}
                </span>
              )}
              <h1>{event.name}</h1>
              <p className="st-ev-org">
                {logo && event.clubs ? (
                  <span aria-hidden className="st-ev-org-logo">
                    <SafeImg
                      src={logo}
                      alt=""
                      fallback={event.clubs.name.charAt(0).toUpperCase()}
                    />
                  </span>
                ) : (
                  <Building2 aria-hidden />
                )}
                {event.clubs?.name ?? "Organizer not listed"}
              </p>
            </header>

            <section
              className="st-ev-card order-4 lg:order-none"
              aria-labelledby="about-h"
            >
              <h2 id="about-h">About the event</h2>
              {squarePoster ? (
                <div className="st-ev-about-row">
                  <p className="st-ev-about">{aboutText}</p>
                  <figure className="st-ev-art">
                    <SafeImg
                      src={squarePoster}
                      alt={`${event.name} poster`}
                      loading="lazy"
                      fallback={null}
                    />
                  </figure>
                </div>
              ) : (
                <p className="st-ev-about">{aboutText}</p>
              )}
            </section>

            <EventDetails event={event} />
          </div>

          <EventRail
            palette={palette}
            poster={<Poster event={event} prefer="21:9" phone="16:9" eager />}
            dateLabel={dateRange(event.start_datetime, event.end_datetime)}
            startPill={untilLabel(start, now, "In")}
            timeLabel={timeLabel}
            place={place}
            website={event.website}
            priceLabel={price ? inr(price) : "Free"}
            seats={seats}
            deadline={deadline}
            note={
              student && r.info ? (
                <>
                  {/* Announced when it changes (registered, declined…). */}
                  {state.key !== "open" && (
                    <p
                      className="st-ev-note"
                      role="status"
                      data-tone={state.pillTone}
                    >
                      <span>
                        <strong>{state.title}</strong>
                        <em className="st-ev-chip" data-tone={state.pillTone}>
                          {state.pill}
                        </em>
                      </span>
                      {state.text}
                    </p>
                  )}
                  {state.error && (
                    <p className="st-ev-note" role="alert" data-tone="err">
                      {state.error}
                    </p>
                  )}
                  {r.info.meeting_link && !r.ended && (
                    <a
                      href={r.info.meeting_link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="og-ghost w-full justify-center"
                    >
                      <Video className="size-4" aria-hidden /> Join online
                    </a>
                  )}
                  {state.key === "registered" &&
                    new Date(
                      event.end_datetime || event.start_datetime
                    ).getTime() > now && (
                      <CheckinPass eventId={event.id} eventName={event.name} />
                    )}
                </>
              ) : null
            }
            action={
              !student ? null : r.info ? (
                <div className={docked ? "max-lg:hidden" : undefined}>
                  {register}
                </div>
              ) : r.loadError ? null : (
                <div className="og-skel st-ev-action-skel" />
              )
            }
            footer={
              student && state.canCancel && r.info?.cancellation.ok ? (
                <button
                  type="button"
                  onClick={r.cancel}
                  disabled={r.busy}
                  className="st-rcard-cancel"
                >
                  {r.busy ? "Cancelling…" : "Cancel registration"}
                </button>
              ) : student && state.canCancel && r.info ? (
                <p className="text-center text-xs text-[var(--og-muted)]">
                  {r.info.cancellation.reason}
                </p>
              ) : null
            }
            onShare={share}
            shareLabel={copied ? "Link copied" : "Share"}
            calendarHref={calendarLink(
              event.name,
              start,
              end,
              place,
              typeof window === "undefined" ? "" : window.location.href
            )}
          />
        </div>

        {showPasses && (
          <PassesSection
            event={event}
            r={r}
            details={details}
            detailsError={detailsError}
            setDetails={setDetails}
            onConfirm={confirm}
            teamsToo={teamsToo}
            teamBlock={teamBlock}
            myEmail={session?.user?.email ?? null}
          />
        )}

        <EventSchedule eventId={event.id} />

        <EventWinners eventId={event.id} />

        {student && r.signedIn && <FeedbackPanel eventId={event.id} />}

        {event.clubs && (
          <section className="mt-20 max-md:mt-8" aria-labelledby="org-h">
            <h2 id="org-h" className="st-display">
              About the Organizer
            </h2>
            <div className="st-dash st-organizer mt-6 max-md:mt-3">
              <p className="whitespace-pre-line text-sm leading-[1.7] text-[var(--og-muted)]">
                {event.clubs.about ||
                  `${event.clubs.name} runs events for students at MLRIT.`}
              </p>
              <div className="st-organizer-mark">
                <span aria-hidden>
                  <SafeImg
                    src={logo}
                    alt=""
                    fallback={event.clubs.name.charAt(0).toUpperCase()}
                  />
                </span>
                <strong>{event.clubs.name}</strong>
              </div>
            </div>
          </section>
        )}

        {docked && (
          <div className="st-ev-dock lg:hidden">
            <p>
              <strong>{price ? inr(price) : "Free"}</strong>
              <span>
                {r.passes.length > 0 && !chosen
                  ? "Choose a pass"
                  : (deadline?.title ?? dayMonthYearFmt.format(start))}
              </span>
            </p>
            {register}
          </div>
        )}
      </article>

      {past.length > 0 && (
        <section className="mt-20 max-md:mt-8" aria-labelledby="past-h">
          <h2
            id="past-h"
            className="st-display mx-auto mb-6 w-[min(980px,calc(100%-32px))] max-md:mb-3 max-md:w-full"
          >
            Past Events
          </h2>
          <Carousel count={past.length} label="Past events" dots={false} wide>
            {past.map((e) => (
              <Link key={e.id} href={`/events/${e.id}`} className="st-wide">
                <Poster event={e} prefer="21:9" />
                <span>{e.name}</span>
              </Link>
            ))}
          </Carousel>
        </section>
      )}

      <Footer />
    </div>
  );
}

/** Pass choice, the college-details form and the team panel. */
function PassesSection({
  event,
  r,
  details,
  detailsError,
  setDetails,
  onConfirm,
  teamsToo,
  teamBlock,
  myEmail,
}: {
  event: EventDetail;
  r: ReturnType<typeof useRegistration>;
  details: DetailsInput | null;
  detailsError: string | null;
  setDetails: (d: DetailsInput | null) => void;
  onConfirm: () => void;
  teamsToo: boolean;
  teamBlock: string | null;
  myEmail: string | null;
}) {
  const chosen = r.chosen;
  return (
    <section
      id="passes"
      className="mt-16 scroll-mt-24 max-md:mt-8"
      aria-labelledby="passes-h"
    >
      <h2 id="passes-h" className="st-display">
        {r.passes.length ? "Passes" : "Registration"}
      </h2>
      {r.loadError && (
        <p role="alert" className="og-note og-note--err mt-4">
          {r.loadError}
          <button
            type="button"
            onClick={r.reload}
            className="ml-auto underline"
          >
            Retry
          </button>
        </p>
      )}
      {r.passes.length > 0 && (
        <div
          role="radiogroup"
          aria-label="Choose a pass"
          className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-4 max-md:mt-3 max-md:gap-3 md:max-w-[560px]"
        >
          {r.passes.map((p, i) => {
            const mine = r.reg?.ticket_id === p.id;
            return (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={r.selected === p.id}
                disabled={!!r.reg && !mine}
                onClick={() => r.setSelected(p.id)}
                className="st-pass og-rise disabled:opacity-50"
                style={{
                  ["--tier" as string]: TIERS[i % TIERS.length],
                  ["--i" as string]: i,
                }}
              >
                <span className="min-w-0">
                  <span className="block truncate">{p.name}</span>
                  <small>
                    {mine
                      ? "Your pass"
                      : p.remaining > 0
                        ? `${p.remaining} left`
                        : "Sold out · waitlist"}
                  </small>
                </span>
                <span className="price">
                  {inr(p.price)} <ArrowRight className="size-4" aria-hidden />
                </span>
              </button>
            );
          })}
          {chosen && chosen.inclusions.length > 0 && (
            <ul
              className="list-disc pl-5 text-sm leading-[1.7] text-[var(--og-muted)]"
              aria-label="What's included"
            >
              {chosen.inclusions.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      {details && !r.reg && r.info?.profile && (
        <form
          id="reg-form"
          className="st-dash mt-6 p-5 max-md:mt-4 max-md:scroll-mt-[72px]"
          aria-labelledby="reg-form-h"
          onSubmit={(e) => {
            e.preventDefault();
            onConfirm();
          }}
        >
          <h3 id="reg-form-h" className="mb-4 text-sm font-semibold">
            Your details for this registration
          </h3>
          <StudentDetailsForm
            profile={r.info.profile}
            value={details}
            onChange={setDetails}
          />
          {(detailsError || r.actionError) && (
            <p role="alert" className="og-note og-note--err mt-4">
              {detailsError ?? r.actionError}
            </p>
          )}
          <div className="mt-5 flex flex-wrap gap-2">
            <button type="submit" className="og-btn" disabled={r.busy}>
              {r.busy
                ? "Registering…"
                : r.full
                  ? "Confirm and join waitlist"
                  : "Confirm registration"}
            </button>
            <button
              type="button"
              className="og-ghost"
              onClick={() => setDetails(null)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}
      {teamsToo && r.info && (
        <TeamPanel
          eventId={event.id}
          ticketId={r.selected}
          canJoin={r.signedIn && !teamBlock && !r.ended}
          blockedReason={
            r.ended
              ? "This event has ended."
              : (teamBlock ??
                (r.signedIn
                  ? null
                  : "Log in with your student account to register."))
          }
          onChanged={r.reload}
          myEmail={myEmail}
          profile={r.info.profile}
        />
      )}
    </section>
  );
}

const dateFmt = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});
const ord = (n: number) => ["1st", "2nd", "3rd", "4th"][n - 1] ?? `${n}th`;

/** Who can join, the format, rules, prizes and who to contact. */
function EventDetails({ event }: { event: EventDetail }) {
  const opens = event.registration_opens_at ?? event.publish_at;
  const closes = event.registration_closes_at ?? event.start_datetime;
  const years = event.eligible_years ?? [];
  const branches = event.eligible_branches ?? [];
  const teamEvent = event.participation === "team";
  const facts: { label: string; value: string; icon: React.ReactNode }[] = [
    {
      label: "Who can join",
      icon: <Users aria-hidden />,
      value: [
        years.length
          ? `${[...years].sort().map(ord).join(", ")} years`
          : "All years",
        branches.length ? branches.join(", ") : "all branches",
      ].join(" · "),
    },
    {
      label: "Format",
      icon: teamEvent ? <Users aria-hidden /> : <User aria-hidden />,
      value:
        event.participation === "both"
          ? `Individual, or teams of ${event.team_min ?? 1}–${event.team_max ?? event.team_min ?? 1}`
          : teamEvent
            ? `Teams of ${event.team_min ?? 1}–${event.team_max ?? event.team_min ?? 1}`
            : "Individual",
    },
    {
      label: "Registration",
      icon: <CalendarClock aria-hidden />,
      value: `${opens ? `Opens ${dateFmt.format(new Date(opens))} · ` : ""}Closes ${dateFmt.format(new Date(closes))}`,
    },
  ];
  if (event.max_participants)
    facts.push({
      label: teamEvent ? "Teams" : "Seats",
      icon: <Ticket aria-hidden />,
      value: `Up to ${event.max_participants}`,
    });
  if (event.event_mode && event.event_mode !== "in_person")
    facts.push({
      label: "Mode",
      icon: <Globe aria-hidden />,
      value:
        event.event_mode === "online" ? "Online" : "Hybrid (online + venue)",
    });
  const contact = [event.contact_name, event.contact_email, event.contact_phone]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <section
        className="st-ev-card st-ev-card--sm order-5 lg:order-none"
        aria-labelledby="details-h"
      >
        <h2 id="details-h">Participation details</h2>
        <dl className="st-ev-tiles">
          {facts.map((f) => (
            <div key={f.label} className="st-ev-tile">
              <dt>
                {f.icon}
                {f.label}
              </dt>
              <dd>{f.value}</dd>
            </div>
          ))}
        </dl>
        {contact && (
          <p className="st-ev-contact">
            <Mail aria-hidden />
            {contact}
          </p>
        )}
      </section>
      {[
        ["Rules", event.rules],
        ["Prizes", event.prizes],
      ].map(
        ([k, v]) =>
          v && (
            <section
              key={k}
              className="st-ev-card st-ev-card--sm order-6 lg:order-none"
            >
              <h2>{k}</h2>
              <p className="st-ev-about">{v}</p>
            </section>
          )
      )}
    </>
  );
}
