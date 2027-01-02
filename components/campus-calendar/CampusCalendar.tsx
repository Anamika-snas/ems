"use client";

import "./campus-calendar.css";
import type React from "react";
import { useMemo, useState } from "react";
import Link from "next/link";
import * as Dialog from "@radix-ui/react-dialog";
import {
  addDays,
  addMonths,
  addWeeks,
  format,
  isSameDay,
  isSameMonth,
  isToday,
} from "date-fns";
import {
  AlertTriangle,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  MapPin,
  Plus,
  RotateCw,
  Search,
  Tag,
  Users,
  X,
} from "lucide-react";
import { useReturnFocus } from "@/components/ui/dialog";
import { friendlyError, useEvents } from "@/components/discover/useEvents";
import {
  eventBlurb,
  eventCover,
  eventLocation,
  formatEventTime,
  isOnlineEvent,
  type DiscoverEvent,
} from "@/components/discover/types";
import {
  CATEGORIES,
  CATEGORY_LABEL,
  WEEKDAYS,
  calCategory,
  eventsOn,
  googleCalendarUrl,
  monthArt,
  monthGrid,
  monthTone,
  rangeLabel,
  weekDays,
  type CalCategory,
  type CalView,
} from "./calendar-utils";

const VIEWS: { key: CalView; label: string }[] = [
  { key: "month", label: "Month" },
  { key: "week", label: "Week" },
  { key: "day", label: "Day" },
];

const time = (e: DiscoverEvent) =>
  e.start_datetime ? new Date(e.start_datetime).getTime() : 0;
const venueOf = (e: DiscoverEvent) =>
  isOnlineEvent(e) ? "Online" : eventLocation(e) || "Venue TBA";

// ── Small pieces ────────────────────────────────────────────────────────────

function EventChip({
  event,
  onOpen,
  withTime = false,
  className = "",
}: {
  event: DiscoverEvent;
  onOpen: (e: DiscoverEvent) => void;
  withTime?: boolean;
  className?: string;
}) {
  const t = formatEventTime(event.start_datetime);
  return (
    <button
      type="button"
      onClick={() => onOpen(event)}
      className={`cc-chip cc-cat-${calCategory(event)} block w-full truncate rounded-md px-1.5 py-0.5 text-left text-[11px] font-semibold leading-tight ${className}`}
      title={event.name}
    >
      {withTime && t && <span className="mr-1 opacity-75">{t}</span>}
      {event.name}
    </button>
  );
}

function EmptyNote({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-[var(--cc-r-md)] border border-dashed border-[var(--cc-line-strong)] px-4 py-6 text-center text-sm text-[var(--cc-muted)]">
      {children}
    </p>
  );
}

function AgendaItem({
  event,
  index,
  onOpen,
}: {
  event: DiscoverEvent;
  index: number;
  onOpen: (e: DiscoverEvent) => void;
}) {
  const cat = calCategory(event);
  return (
    <button
      type="button"
      onClick={() => onOpen(event)}
      className="group flex w-full items-stretch gap-3 rounded-2xl p-2 text-left transition-colors hover:bg-[var(--cc-hover)]"
    >
      <span className="relative size-16 shrink-0 overflow-hidden rounded-[var(--cc-r-sm)] bg-[var(--cc-hover)]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={eventCover(event, index, "1x1")}
          alt=""
          loading="lazy"
          className="size-full object-cover"
        />
      </span>
      <span className="min-w-0 flex-1 py-0.5">
        <span
          className={`cc-chip cc-cat-${cat} inline-block rounded-full px-2 py-px text-[10px] font-semibold uppercase tracking-wide`}
        >
          {CATEGORY_LABEL[cat]}
        </span>
        <span className="mt-1 block truncate text-sm font-semibold">
          {event.name}
        </span>
        <span className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-[var(--cc-muted)]">
          <Clock className="size-3 shrink-0" aria-hidden />
          {formatEventTime(event.start_datetime) ?? "Time TBA"}
          <span aria-hidden>·</span>
          <span className="truncate">{venueOf(event)}</span>
        </span>
      </span>
    </button>
  );
}

// ── Views ───────────────────────────────────────────────────────────────────

function MonthView({
  date,
  events,
  ready,
  selected,
  onSelect,
  onOpen,
}: {
  date: Date;
  events: DiscoverEvent[];
  ready: boolean;
  selected: Date;
  onSelect: (d: Date) => void;
  onOpen: (e: DiscoverEvent) => void;
}) {
  const days = monthGrid(date);
  const weeks = Array.from({ length: days.length / 7 }, (_, i) =>
    days.slice(i * 7, i * 7 + 7)
  );
  const tone = monthTone(date);
  const monthEvents = events
    .filter(
      (e) => e.start_datetime && isSameMonth(new Date(e.start_datetime), date)
    )
    .sort((a, b) => time(a) - time(b));
  const inMonth = monthEvents.length;
  const highlights = monthEvents.slice(0, 4);
  const heading = (
    <>
      <h2 className="cc-display text-2xl sm:text-3xl">
        {format(date, "MMMM")}{" "}
        <span className="text-[var(--cc-faint)]">{format(date, "yyyy")}</span>
      </h2>
      <p className="cc-eyebrow pb-1 max-sm:mt-2">
        {inMonth} event{inMonth === 1 ? "" : "s"}
      </p>
    </>
  );

  return (
    <div
      className={`cc-tone-${tone} grid overflow-hidden rounded-[var(--cc-r-lg)] border border-[var(--cc-line)] lg:grid-cols-[minmax(0,5fr)_minmax(0,9fr)]`}
    >
      {/* Artwork side — the illustration carries the month name. On phones it
          is a small picture beside the heading, so the days stay in view. */}
      <div className="flex flex-col border-[var(--cc-line)] bg-[var(--cc-surface)] max-lg:border-b max-sm:flex-row max-sm:items-center max-sm:gap-4 max-sm:border-b-0 max-sm:px-4 max-sm:pt-4 lg:border-r">
        {/* Full artwork, never cropped (it is 352×300). */}
        <div className="relative max-sm:w-32 max-sm:shrink-0 max-sm:overflow-hidden max-sm:rounded-[10px]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={monthArt(date)}
            alt={`${format(date, "MMMM")} illustration`}
            width={352}
            height={300}
            className="block h-auto w-full"
          />
          <span className="dz-dark-chip absolute bottom-3 right-3 rounded-full px-3 py-1 text-sm font-semibold max-sm:hidden">
            {format(date, "yyyy")}
          </span>
        </div>
        <div className="min-w-0 sm:hidden">{heading}</div>
        {/* Month highlights fill the rest of the column on desktop. */}
        <div className="hidden flex-1 flex-col p-4 lg:flex">
          <p className="cc-eyebrow">This month</p>
          {ready && highlights.length === 0 && (
            <p className="mt-2 text-sm text-[var(--cc-muted)]">
              No events this month yet.
            </p>
          )}
          <ul className="mt-2 grid grid-cols-[minmax(0,1fr)] gap-2">
            {highlights.map((e) => (
              <li key={e.id}>
                <button
                  type="button"
                  onClick={() => onOpen(e)}
                  className="flex w-full items-center gap-2.5 rounded-xl p-1.5 text-left transition-colors hover:bg-[var(--cc-hover)]"
                >
                  <span className="cc-display w-8 shrink-0 text-center text-xl tabular-nums">
                    {format(new Date(e.start_datetime!), "d")}
                  </span>
                  <span
                    aria-hidden
                    className={`cc-dot cc-cat-${calCategory(e)} size-2 shrink-0 rounded-full`}
                  />
                  <span className="min-w-0 truncate text-sm font-medium">
                    {e.name}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {inMonth > highlights.length && (
            <p className="mt-2 px-1.5 text-xs text-[var(--cc-faint)]">
              and {inMonth - highlights.length} more this month
            </p>
          )}
        </div>
      </div>

      {/* Date panel */}
      <div className="cc-panel flex min-w-0 flex-col p-4 max-sm:px-2 sm:p-6">
        <div className="flex items-end justify-between gap-3 max-sm:hidden">
          {heading}
        </div>

        <div
          role="grid"
          aria-label={format(date, "MMMM yyyy")}
          className="grid grid-cols-7 gap-1 max-sm:gap-x-0 sm:mt-5"
        >
          <div role="row" className="contents">
            {WEEKDAYS.map((d) => (
              <div
                key={d}
                role="columnheader"
                className="cc-eyebrow pb-1 text-center"
              >
                {d}
              </div>
            ))}
          </div>
          {weeks.map((week) => (
            <div key={week[0].toISOString()} role="row" className="contents">
              {week.map((day) => {
                const list = eventsOn(events, day).sort(
                  (a, b) => time(a) - time(b)
                );
                const isSel = isSameDay(day, selected);
                return (
                  <div
                    key={day.toISOString()}
                    role="gridcell"
                    aria-selected={isSel}
                    data-outside={!isSameMonth(day, date)}
                    data-selected={isSel}
                    className="cc-day relative flex min-h-[52px] min-w-0 flex-col gap-1 p-1 sm:min-h-[84px]"
                  >
                    <button
                      type="button"
                      onClick={() => onSelect(day)}
                      aria-label={`${format(day, "EEEE d MMMM")}${
                        list.length
                          ? `, ${list.length} event${list.length === 1 ? "" : "s"}`
                          : ""
                      }`}
                      className={`grid size-7 place-items-center self-center rounded-full text-sm font-medium tabular-nums max-sm:after:absolute max-sm:after:inset-0 sm:self-start ${
                        isToday(day) ? "cc-today-ring" : ""
                      }`}
                    >
                      {format(day, "d")}
                    </button>
                    {/* Phones: dots. Larger screens: up to two labels. */}
                    {list.length > 0 && (
                      <div className="flex justify-center gap-0.5 sm:hidden">
                        {list.slice(0, 3).map((e) => (
                          <span
                            key={e.id}
                            aria-hidden
                            className={`cc-dot cc-cat-${calCategory(e)} size-1.5 rounded-full`}
                          />
                        ))}
                      </div>
                    )}
                    <div className="hidden flex-col gap-0.5 sm:flex">
                      {list.slice(0, 2).map((e) => (
                        <EventChip key={e.id} event={e} onOpen={onOpen} />
                      ))}
                      {list.length > 2 && (
                        <button
                          type="button"
                          onClick={() => onSelect(day)}
                          className="text-left text-[11px] font-medium text-[var(--cc-muted)] hover:text-[var(--cc-text)] hover:underline"
                        >
                          +{list.length - 2} more
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function WeekView({
  date,
  events,
  onSelectDay,
  onOpen,
}: {
  date: Date;
  events: DiscoverEvent[];
  onSelectDay: (d: Date) => void;
  onOpen: (e: DiscoverEvent) => void;
}) {
  return (
    <div className="grid gap-3 md:grid-cols-7">
      {weekDays(date).map((day) => {
        const list = eventsOn(events, day).sort((a, b) => time(a) - time(b));
        return (
          <section
            key={day.toISOString()}
            aria-label={format(day, "EEEE d MMMM")}
            className="cc-paper flex min-w-0 flex-col p-3 md:min-h-[260px]"
          >
            <button
              type="button"
              onClick={() => onSelectDay(day)}
              className="flex items-baseline gap-2 rounded-lg text-left md:flex-col md:gap-0"
            >
              <span className="cc-eyebrow">{format(day, "EEE")}</span>
              <span
                className={`cc-display text-2xl tabular-nums ${
                  isToday(day)
                    ? "rounded-md bg-[var(--cc-accent)] px-1.5 text-white"
                    : ""
                }`}
              >
                {format(day, "d")}
              </span>
            </button>
            <div className="mt-2 flex flex-col gap-1.5">
              {list.length === 0 ? (
                <p className="text-xs text-[var(--cc-faint)]">No events</p>
              ) : (
                list.map((e) => (
                  <EventChip
                    key={e.id}
                    event={e}
                    onOpen={onOpen}
                    withTime
                    className="whitespace-normal !py-1 [display:-webkit-box] [-webkit-line-clamp:3] [-webkit-box-orient:vertical]"
                  />
                ))
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function DayView({
  date,
  events,
  onOpen,
}: {
  date: Date;
  events: DiscoverEvent[];
  onOpen: (e: DiscoverEvent) => void;
}) {
  const list = eventsOn(events, date).sort((a, b) => time(a) - time(b));
  const tone = monthTone(date);
  return (
    <div className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
      <div
        className={`cc-tone-${tone} cc-panel flex flex-row items-center gap-4 rounded-[var(--cc-r-lg)] border border-[var(--cc-line)] p-5 lg:flex-col lg:items-start lg:self-start`}
      >
        <span className="cc-display text-6xl leading-none tabular-nums text-[var(--cc-accent)]">
          {format(date, "d")}
        </span>
        <span>
          <span className="cc-display block text-2xl">
            {format(date, "EEEE")}
          </span>
          <span className="text-sm text-[var(--cc-muted)]">
            {format(date, "MMMM yyyy")}
          </span>
        </span>
      </div>
      <div className="cc-paper p-3 sm:p-4">
        {list.length === 0 ? (
          <EmptyNote>Nothing scheduled on this day.</EmptyNote>
        ) : (
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-1">
            {list.map((e, i) => (
              <li key={e.id}>
                <AgendaItem event={e} index={i} onOpen={onOpen} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

// ── Details dialog ──────────────────────────────────────────────────────────

function EventDialog({
  event,
  container,
  onClose,
}: {
  event: DiscoverEvent | null;
  container: HTMLElement | null;
  onClose: () => void;
}) {
  const returnFocus = useReturnFocus();
  const cat = event ? calCategory(event) : "club";
  const venue = event ? venueOf(event) : "";
  const gcal = event ? googleCalendarUrl(event, venue) : null;
  const blurb = event ? eventBlurb(event) : null;

  return (
    <Dialog.Root open={!!event} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal container={container}>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[rgba(6,7,25,0.75)] backdrop-blur-sm" />
        {event && (
          <Dialog.Content
            {...returnFocus}
            className="cc fixed left-1/2 top-1/2 z-50 max-h-[90dvh] w-[calc(100%-24px)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[var(--cc-r-lg)] border border-[var(--cc-line-strong)] bg-[var(--cc-surface)] text-[var(--cc-text)] shadow-[0_24px_64px_-16px_rgba(0,0,0,0.7)]"
          >
            <div className="relative aspect-[16/9] bg-[var(--cc-raised)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={eventCover(event, 0)}
                alt=""
                className="size-full object-cover"
              />
              <span className="dz-dark-chip absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium">
                <span
                  aria-hidden
                  className={`cc-dot cc-cat-${cat} size-2 rounded-full`}
                />
                {CATEGORY_LABEL[cat]}
              </span>
              <Dialog.Close
                aria-label="Close"
                className="dz-dark-chip absolute right-3 top-3 grid size-9 place-items-center rounded-full max-sm:size-11"
              >
                <X className="size-4" aria-hidden />
              </Dialog.Close>
            </div>
            <div className="p-5 sm:p-6">
              <Dialog.Title className="cc-display text-2xl">
                {event.name}
              </Dialog.Title>
              <dl className="mt-4 grid gap-2.5 text-sm">
                <div className="flex items-center gap-2.5">
                  <dt className="sr-only">Date and time</dt>
                  <Clock
                    className="size-4 shrink-0 text-[var(--cc-faint)]"
                    aria-hidden
                  />
                  <dd className="font-medium">
                    {event.start_datetime
                      ? format(
                          new Date(event.start_datetime),
                          "EEEE, d MMMM yyyy"
                        )
                      : "Date TBA"}
                    {formatEventTime(event.start_datetime) &&
                      ` · ${formatEventTime(event.start_datetime)}`}
                  </dd>
                </div>
                <div className="flex items-center gap-2.5">
                  <dt className="sr-only">Venue</dt>
                  <MapPin
                    className="size-4 shrink-0 text-[var(--cc-faint)]"
                    aria-hidden
                  />
                  <dd>{venue}</dd>
                </div>
                <div className="flex items-center gap-2.5">
                  <dt className="sr-only">Organizer</dt>
                  <Users
                    className="size-4 shrink-0 text-[var(--cc-faint)]"
                    aria-hidden
                  />
                  <dd>{event.club?.name ?? "Organizer TBA"}</dd>
                </div>
                <div className="flex items-center gap-2.5">
                  <dt className="sr-only">Category</dt>
                  <Tag
                    className="size-4 shrink-0 text-[var(--cc-faint)]"
                    aria-hidden
                  />
                  <dd>{event.theme?.trim() || CATEGORY_LABEL[cat]}</dd>
                </div>
              </dl>
              <Dialog.Description className="mt-4 text-sm leading-relaxed text-[var(--cc-muted)]">
                {blurb ?? "No description yet."}
              </Dialog.Description>
              <div className="mt-6 flex flex-wrap gap-2 max-sm:[&>*]:flex-1">
                <Link
                  href={`/events/${event.id}`}
                  className="cc-btn cc-btn--accent"
                >
                  View event & register
                </Link>
                {gcal && (
                  <a
                    href={gcal}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="cc-btn cc-btn--ghost"
                  >
                    <CalendarPlus className="size-4" aria-hidden />
                    Google Calendar
                    <ExternalLink
                      className="size-3 text-[var(--cc-faint)]"
                      aria-hidden
                    />
                  </a>
                )}
              </div>
            </div>
          </Dialog.Content>
        )}
      </Dialog.Portal>
    </Dialog.Root>
  );
}

// ── Page component ──────────────────────────────────────────────────────────

/**
 * Campus Calendar: month / week / day views over approved events, with
 * search, category filters and an event details dialog.
 */
export function CampusCalendar({
  createHref,
  initialDate,
  initialView,
}: {
  /** Shown as "Create Event" only for organizers / admins. */
  createHref?: string | null;
  /** Day to open on (e.g. from ?date=); defaults to today. */
  initialDate?: Date | null;
  initialView?: CalView | null;
}) {
  const { events, status, error, retry } = useEvents({
    approvedOnly: true,
    ascending: true,
  });
  const [view, setView] = useState<CalView>(initialView ?? "month");
  const [selected, setSelected] = useState(() => initialDate ?? new Date());
  const [query, setQuery] = useState("");
  const [hidden, setHidden] = useState<Set<CalCategory>>(new Set());
  const [open, setOpen] = useState<DiscoverEvent | null>(null);
  const [root, setRoot] = useState<HTMLDivElement | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return events.filter((e) => {
      if (hidden.has(calCategory(e))) return false;
      if (!q) return true;
      return [e.name, e.description, e.club?.name, e.venue, e.theme]
        .filter(Boolean)
        .some((v) => v!.toLowerCase().includes(q));
    });
  }, [events, query, hidden]);

  const step = (dir: 1 | -1) =>
    setSelected((d) =>
      view === "month"
        ? addMonths(d, dir)
        : view === "week"
          ? addWeeks(d, dir)
          : addDays(d, dir)
    );

  const toggleCat = (c: CalCategory) =>
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(c)) next.delete(c);
      else next.add(c);
      return next;
    });

  const dayList = eventsOn(filtered, selected).sort(
    (a, b) => time(a) - time(b)
  );
  const periodHasEvents =
    view === "month"
      ? filtered.some(
          (e) =>
            e.start_datetime &&
            isSameMonth(new Date(e.start_datetime), selected)
        )
      : view === "week"
        ? weekDays(selected).some((d) => eventsOn(filtered, d).length > 0)
        : dayList.length > 0;
  const filtering = query.trim() !== "" || hidden.size > 0;

  return (
    <div ref={setRoot} className="cc">
      <div className="cc-board">
        {/* Header */}
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="cc-display text-2xl sm:text-[28px]">
              Campus calendar
            </h1>
            <p className="mt-1.5 text-sm text-[var(--cc-muted)]">
              Discover what&apos;s happening around campus.
            </p>
          </div>
          {createHref && (
            <Link href={createHref} className="cc-btn cc-btn--accent">
              <Plus className="size-4" aria-hidden />
              Create Event
            </Link>
          )}
        </div>

        {/* Toolbar */}
        <div className="relative mt-4 flex flex-wrap items-center gap-2 sm:mt-6">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => step(-1)}
              aria-label={`Previous ${view}`}
              className="cc-btn cc-btn--ghost cc-icon-btn"
            >
              <ChevronLeft className="size-5" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => step(1)}
              aria-label={`Next ${view}`}
              className="cc-btn cc-btn--ghost cc-icon-btn"
            >
              <ChevronRight className="size-5" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => setSelected(new Date())}
              className="cc-btn cc-btn--ghost"
            >
              Today
            </button>
          </div>
          <p aria-live="polite" className="cc-display mx-1 text-lg sm:text-xl">
            {rangeLabel(selected, view)}
          </p>

          <div
            role="group"
            aria-label="View"
            className="cc-seg ml-auto max-sm:w-full max-sm:[&>button]:flex-1"
          >
            {VIEWS.map((v) => (
              <button
                key={v.key}
                type="button"
                aria-pressed={view === v.key}
                onClick={() => setView(v.key)}
              >
                {v.label}
              </button>
            ))}
          </div>
        </div>

        {/* Search + category filters */}
        <div className="relative mt-3 flex flex-wrap items-center gap-2 sm:mt-4">
          <label className="cc-input flex h-10 w-full items-center gap-2 rounded-[var(--cc-r-sm)] px-3 sm:w-64">
            <Search
              className="size-4 shrink-0 text-[var(--cc-faint)]"
              aria-hidden
            />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search events"
              aria-label="Search calendar events"
              className="w-full bg-transparent text-sm outline-none"
            />
          </label>
          <div
            role="group"
            aria-label="Categories"
            className="flex flex-wrap gap-1.5"
          >
            {CATEGORIES.map((c) => {
              const on = !hidden.has(c.key);
              return (
                <button
                  key={c.key}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleCat(c.key)}
                  className="cc-filter"
                >
                  <span
                    aria-hidden
                    className={`cc-dot cc-cat-${c.key} size-2.5 rounded-full ${on ? "" : "opacity-40"}`}
                  />
                  {c.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="relative mt-4 sm:mt-6">
          <div aria-busy={status === "loading"} className="grid gap-5">
            {status === "error" && (
              <div
                role="alert"
                className="cc-paper flex flex-col items-start gap-3 p-5 sm:flex-row sm:items-center"
              >
                <AlertTriangle
                  className="size-6 shrink-0 text-[#f87171]"
                  aria-hidden
                />
                <div className="flex-1">
                  <p className="font-semibold">
                    The calendar couldn&apos;t load events
                  </p>
                  <p className="text-sm text-[var(--cc-muted)]">
                    {friendlyError(error)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={retry}
                  className="cc-btn cc-btn--ghost"
                >
                  <RotateCw className="size-4" aria-hidden />
                  Try again
                </button>
              </div>
            )}
            {status === "loading" && (
              <p role="status" className="text-sm text-[var(--cc-muted)]">
                Loading events…
              </p>
            )}

            {view === "month" && (
              <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
                <MonthView
                  date={selected}
                  events={filtered}
                  ready={status === "ready"}
                  selected={selected}
                  onSelect={setSelected}
                  onOpen={setOpen}
                />
                <aside
                  aria-label={`Events on ${format(selected, "d MMMM")}`}
                  className="cc-paper flex flex-col p-4 xl:self-start"
                >
                  <p className="cc-eyebrow">
                    {isToday(selected) ? "Today" : format(selected, "EEEE")}
                  </p>
                  <p className="cc-display text-2xl">
                    {format(selected, "d MMMM")}
                  </p>
                  <div className="mt-3">
                    {status === "ready" && dayList.length === 0 ? (
                      <EmptyNote>Nothing scheduled on this day.</EmptyNote>
                    ) : (
                      <ul className="grid grid-cols-[minmax(0,1fr)] gap-1">
                        {dayList.map((e, i) => (
                          <li key={e.id}>
                            <AgendaItem event={e} index={i} onOpen={setOpen} />
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </aside>
              </div>
            )}

            {view === "week" && (
              <WeekView
                date={selected}
                events={filtered}
                onSelectDay={(d) => {
                  setSelected(d);
                  setView("day");
                }}
                onOpen={setOpen}
              />
            )}

            {view === "day" && (
              <DayView date={selected} events={filtered} onOpen={setOpen} />
            )}

            {status === "ready" &&
              !periodHasEvents &&
              (view === "week" || (view === "month" && filtering)) && (
                <p className="rounded-[var(--cc-r-md)] border border-[var(--cc-line)] bg-[var(--cc-raised)] px-4 py-3 text-sm text-[var(--cc-muted)]">
                  {filtering
                    ? "No events match your search or filters in this period."
                    : `No events scheduled this ${view}.`}{" "}
                  {filtering && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuery("");
                        setHidden(new Set());
                      }}
                      className="font-medium text-[var(--cc-accent)] underline-offset-2 hover:underline"
                    >
                      Clear filters
                    </button>
                  )}
                </p>
              )}
          </div>
        </div>
      </div>

      <EventDialog
        event={open}
        container={root}
        onClose={() => setOpen(null)}
      />
    </div>
  );
}
