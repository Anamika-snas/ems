"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarRange, Info, MapPin, Mic2 } from "lucide-react";
import {
  formatDay,
  formatTime,
  groupByDay,
  istDate,
  sessionCategoryLabel,
  sessionState,
  type Session,
} from "@/lib/events/schedule";
import { useSessionState } from "@/lib/session-state";

/** Published schedule on the public event page: one tab per day. */
export function EventSchedule({ eventId }: { eventId: string }) {
  const [sessions, setSessions] = useSessionState<Session[]>(
    `schedule:${eventId}`,
    []
  );
  const [now, setNow] = useState(() => Date.now());
  const [day, setDay] = useState<string | null>(null);

  useEffect(() => {
    let off = false;
    fetch(`/api/events/${eventId}/schedule`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((b) => !off && b?.data?.sessions && setSessions(b.data.sessions))
      .catch(() => {});
    // Keep Now / Up next right while the page stays open.
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => {
      off = true;
      clearInterval(t);
    };
  }, [eventId, setSessions]);

  const days = useMemo(() => groupByDay(sessions), [sessions]);
  if (!days.length) return null;

  // Open on today when the event is running, else day 1.
  const today = istDate(now);
  const current =
    day ?? (days.some((d) => d.date === today) ? today : days[0].date);
  const shown = days.find((d) => d.date === current) ?? days[0];
  const nextId = shown.sessions.find(
    (s) => sessionState(s, now) === "upcoming"
  )?.id;

  return (
    <section className="mt-20 max-md:mt-8" aria-labelledby="schedule-h">
      <h2 id="schedule-h" className="st-display inline-flex items-center gap-3">
        <CalendarRange className="size-7" aria-hidden /> Schedule
      </h2>

      {days.length > 1 && (
        <div
          role="tablist"
          aria-label="Days"
          className="mt-6 flex gap-2 overflow-x-auto pb-1 max-md:mt-4"
        >
          {days.map((d, i) => {
            const on = d.date === shown.date;
            return (
              <button
                key={d.date}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setDay(d.date)}
                className={`shrink-0 rounded-lg border px-4 py-2 text-left transition-colors ${
                  on
                    ? "border-[var(--og-text)] bg-white/[0.04]"
                    : "border-[var(--og-line,rgba(255,255,255,.1))] text-[var(--og-muted)] hover:text-[var(--og-text)]"
                }`}
              >
                <span className="block text-xs font-semibold uppercase tracking-wider">
                  Day {i + 1}
                  {d.date === today && (
                    <span className="ml-1.5 text-emerald-400">· Today</span>
                  )}
                </span>
                <span className="block text-sm">{formatDay(d.date)}</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="st-dash mt-4 p-0">
        {days.length === 1 && (
          <p className="border-b border-white/[0.06] px-5 py-3 text-sm font-medium">
            {formatDay(shown.date)}
          </p>
        )}
        <ol
          role={days.length > 1 ? "tabpanel" : undefined}
          className="relative"
        >
          {shown.sessions.map((s) => {
            const state = sessionState(s, now);
            const isBreak = s.category === "break";
            return (
              <li
                key={s.id}
                className={`grid grid-cols-[76px_minmax(0,1fr)] gap-4 border-b border-white/[0.06] px-5 py-4 last:border-b-0 sm:grid-cols-[112px_minmax(0,1fr)] ${
                  state === "done" ? "opacity-55" : ""
                } ${state === "live" ? "bg-emerald-400/[0.05]" : ""}`}
              >
                <div className="pt-0.5 font-mono text-xs leading-5 tabular-nums text-[var(--og-muted)]">
                  <span className="block text-[13px] text-[var(--og-text)]">
                    {formatTime(s.starts_at)}
                  </span>
                  {formatTime(s.ends_at)}
                </div>
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-xs text-[var(--og-muted)]">
                    <span>{sessionCategoryLabel(s.category)}</span>
                    {state === "live" && (
                      <span className="inline-flex items-center gap-1.5 font-medium text-emerald-400">
                        <span
                          className="size-1.5 animate-pulse rounded-full bg-emerald-400"
                          aria-hidden
                        />
                        Happening now
                      </span>
                    )}
                    {s.id === nextId && state === "upcoming" && (
                      <span className="font-medium text-[var(--og-text)]">
                        Up next
                      </span>
                    )}
                    {state === "done" && <span>Finished</span>}
                  </p>
                  <h3
                    className={`mt-0.5 font-semibold leading-snug ${isBreak ? "text-[var(--og-muted)]" : ""}`}
                  >
                    {s.title}
                  </h3>
                  {(s.venue || s.speaker) && (
                    <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-[var(--og-muted)]">
                      {s.speaker && (
                        <span className="inline-flex items-center gap-1.5">
                          <Mic2 className="size-3.5" aria-hidden />
                          {s.speaker}
                        </span>
                      )}
                      {s.venue && (
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin className="size-3.5" aria-hidden />
                          {s.venue}
                        </span>
                      )}
                    </p>
                  )}
                  {s.description && (
                    <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[var(--og-muted)]">
                      {s.description}
                    </p>
                  )}
                  {s.instructions && (
                    <p className="mt-2 flex items-start gap-1.5 text-sm">
                      <Info
                        className="mt-0.5 size-3.5 shrink-0 text-[var(--og-muted)]"
                        aria-hidden
                      />
                      {s.instructions}
                    </p>
                  )}
                  {s.banner_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={s.banner_url}
                      alt=""
                      loading="lazy"
                      className="mt-3 aspect-[21/9] w-full max-w-lg rounded-lg object-cover"
                    />
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
      <p className="mt-2 text-xs text-[var(--og-muted)]">Times are in IST.</p>
    </section>
  );
}
