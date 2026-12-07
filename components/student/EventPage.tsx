"use client";

import { isScheduled, liveFilter } from "@/lib/events/visibility";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock,
  Globe,
  Hourglass,
  MapPin,
  Share2,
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
import { shortRange } from "@/components/organizer/format";
import { Footer } from "./Footer";
import { Carousel } from "./Carousel";
import { useRegistration } from "./useRegistration";
import { SafeImg } from "./SafeImg";
import { Poster } from "./Poster";
import { EventWinners } from "./EventWinners";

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
  club_id: string | null;
  website?: string | null;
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
const inr = (n: number) =>
  n === 0
    ? "Free"
    : `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

export function EventPage({ eventId }: { eventId: string }) {
  const [event, setEvent] = useState<EventDetail | null>(null);
  const [past, setPast] = useState<DiscoverEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase
        .from("events")
        .select("*, clubs(name, avatar_url, about)")
        .eq("id", eventId)
        .maybeSingle();
      if (cancelled) return;
      if (error) logger.error("[event page] load failed:", error.message);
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
        if (!cancelled) setPast(toDiscoverEvents(more));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [eventId]);

  if (loading) {
    return (
      <>
        <div className="mx-auto mt-14 grid w-[min(980px,calc(100%-32px))] gap-6 md:grid-cols-[1fr_280px]">
          <div className="space-y-4">
            <div className="og-skel h-16 w-2/3" />
            <div className="og-skel h-40" />
          </div>
          <div className="og-skel aspect-square" />
        </div>
      </>
    );
  }

  if (!event) {
    return (
      <>
        <div className="og-glass mx-auto mt-24 max-w-md p-8 text-center">
          <p className="text-lg font-semibold">Event not found</p>
          <p className="og-sub mt-1">
            It may have been removed or unpublished.
          </p>
          <Link href="/events" className="og-btn mt-5">
            <ArrowLeft className="size-4" aria-hidden /> All events
          </Link>
        </div>
      </>
    );
  }

  const about =
    eventBlurb(event) ?? eventBlurb({ description: event.additional_details });
  const start = new Date(event.start_datetime);
  const end = event.end_datetime ? new Date(event.end_datetime) : null;
  const place = [event.venue, event.city].filter(Boolean).join(", ");
  const logo =
    event.clubs?.avatar_url ||
    (event.clubs ? clubLogo(event.clubs.name) : undefined);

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

  return (
    <div className="flex flex-1 flex-col">
      <article className="mx-auto mt-4 w-[min(980px,100%)]">
        {/* Header */}
        <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_280px]">
          <div className="min-w-0">
            <h1 className="og-rise text-[clamp(40px,6.5vw,72px)] font-extrabold leading-[0.95] tracking-[-0.04em]">
              {event.name}
            </h1>
            <div
              className="og-rise mt-5 flex flex-wrap gap-2"
              style={{ ["--i" as string]: 1 }}
            >
              <a href="#passes" className="og-btn og-btn--sm">
                Register
              </a>
              <button
                type="button"
                onClick={share}
                className="og-ghost h-7 rounded-[7px] px-3 text-xs"
              >
                <Share2 className="size-3.5" aria-hidden />
                {copied ? "Link copied" : "Share"}
              </button>
            </div>
            <section
              className="st-dash og-rise mt-8 p-5"
              style={{ ["--i" as string]: 2 }}
              aria-labelledby="about-h"
            >
              <h2 id="about-h" className="text-sm font-semibold">
                About Event
              </h2>
              <p className="mt-3 whitespace-pre-line text-sm leading-[1.7] text-[var(--og-muted)]">
                {about ?? "The organizers haven't added a description yet."}
              </p>
            </section>
          </div>

          <div className="og-rise space-y-5" style={{ ["--i" as string]: 2 }}>
            <div className="st-poster">
              <Poster event={event} prefer="1x1" eager />
            </div>
            <ul className="st-dash st-facts p-4">
              <li>
                <CalendarDays className="size-4" aria-hidden />
                {shortRange(event.start_datetime, event.end_datetime)}
              </li>
              <li>
                <Clock className="size-4" aria-hidden />
                From {timeFmt.format(start)}
                {end && start.toDateString() === end.toDateString()
                  ? ` to ${timeFmt.format(end)}`
                  : ""}
              </li>
              {place && (
                <li>
                  <MapPin className="size-4" aria-hidden />
                  {place}
                </li>
              )}
              {event.website && (
                <li>
                  <Globe className="size-4" aria-hidden />
                  <a
                    href={event.website}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {event.website.replace(/^https?:\/\//, "")}
                  </a>
                </li>
              )}
            </ul>
          </div>
        </div>

        <Passes event={event} />

        <EventWinners eventId={event.id} />

        {event.clubs && (
          <section className="mt-20" aria-labelledby="org-h">
            <h2 id="org-h" className="st-display">
              About the Organizer
            </h2>
            <div className="st-dash st-organizer mt-6">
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
      </article>

      {past.length > 0 && (
        <section className="mt-20" aria-labelledby="past-h">
          <h2
            id="past-h"
            className="st-display mx-auto mb-6 w-[min(980px,calc(100%-32px))]"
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

function Passes({ event }: { event: EventDetail }) {
  const r = useRegistration(
    event.id,
    event.status,
    event.end_datetime ?? event.start_datetime
  );
  const chosen = r.chosen;
  const callback = `/login/student?callbackUrl=${encodeURIComponent(`/events/${event.id}`)}`;

  const action = (() => {
    if (!r.info) return null;
    if (r.reg) {
      return r.ended ? null : (
        <button
          type="button"
          onClick={r.cancel}
          disabled={r.busy}
          className="og-ghost mt-4 h-8 w-full text-xs"
        >
          {r.busy ? "Cancelling…" : "Cancel registration"}
        </button>
      );
    }
    if (!r.open)
      return (
        <button
          type="button"
          disabled
          className="og-btn og-btn--sm mt-4 w-full"
        >
          {r.ended ? "Event has ended" : "Registration not open yet"}
        </button>
      );
    if (!r.signedIn)
      return (
        <Link href={callback} className="og-btn og-btn--sm mt-4 w-full">
          Log in to register
        </Link>
      );
    return (
      <button
        type="button"
        onClick={r.register}
        disabled={r.busy || (r.passes.length > 0 && !r.selected)}
        className="og-btn og-btn--sm mt-4 w-full"
      >
        {r.busy ? "Registering…" : r.full ? "Join waitlist" : "Register"}
      </button>
    );
  })();

  return (
    <section
      id="passes"
      className="mt-20 scroll-mt-24"
      aria-labelledby="passes-h"
    >
      <h2 id="passes-h" className="st-display">
        {r.passes.length ? "Passes" : "Entry"}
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
      <div className="mt-6 grid gap-8 md:grid-cols-[minmax(0,1fr)_260px] md:items-start">
        <div role="radiogroup" aria-label="Choose a pass" className="space-y-4">
          {!r.info &&
            !r.loadError &&
            [0, 1, 2].map((i) => <div key={i} className="og-skel h-[52px]" />)}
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
          {r.info && r.passes.length === 0 && (
            <div className="st-pass" style={{ ["--tier" as string]: TIERS[0] }}>
              <span>
                {event.event_type === "paid" ? "Paid entry" : "Free entry"}
                <small className="block">
                  {r.seatsLeft == null
                    ? "Open seating"
                    : r.seatsLeft > 0
                      ? `${r.seatsLeft} seats left`
                      : "Full · join the waitlist"}
                </small>
              </span>
            </div>
          )}
        </div>

        <aside
          className="st-pass-card"
          key={chosen?.id ?? "entry"}
          aria-live="polite"
        >
          <p className="st-display !text-[22px]">
            {chosen?.name ??
              (event.event_type === "paid" ? "Paid entry" : "Free entry")}
          </p>
          {chosen && (
            <p className="mt-1 text-sm font-semibold">{inr(chosen.price)}</p>
          )}
          {chosen && chosen.inclusions.length > 0 ? (
            <>
              <p className="mt-3 text-sm">What&apos;s included?</p>
              <ul>
                {chosen.inclusions.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </>
          ) : (
            <p className="mt-3 text-sm text-white/75">
              Entry to the event{chosen ? " with this pass" : ""}.
            </p>
          )}
          {r.reg && (
            <RegStatus reg={r.reg} isPaid={event.event_type === "paid"} />
          )}
          {action}
          {r.actionError && (
            <p role="alert" className="mt-2 text-xs text-red-200">
              {r.actionError}
            </p>
          )}
        </aside>
      </div>
    </section>
  );
}

function RegStatus({
  reg,
  isPaid,
}: {
  reg: NonNullable<ReturnType<typeof useRegistration>["reg"]>;
  isPaid: boolean;
}) {
  const [icon, text] =
    reg.pass_type === "waitlist"
      ? [
          <Hourglass key="i" className="size-4" aria-hidden />,
          "You're on the waitlist. The club will tell you if a seat opens.",
        ]
      : reg.registration_status === "pending"
        ? [
            <Clock key="i" className="size-4" aria-hidden />,
            isPaid
              ? "Reserved. The club confirms once payment is received."
              : "Reserved. Waiting for the club to confirm.",
          ]
        : reg.registration_status === "rejected"
          ? [
              <Hourglass key="i" className="size-4" aria-hidden />,
              "The club declined this registration.",
            ]
          : [
              <CheckCircle2 key="i" className="size-4" aria-hidden />,
              "You're in! Your pass is confirmed.",
            ];
  return (
    <p
      role="status"
      className="mt-4 flex gap-2 rounded-md bg-black/25 p-2.5 text-xs leading-relaxed"
    >
      <span className="mt-0.5 shrink-0">{icon}</span>
      {text}
    </p>
  );
}
