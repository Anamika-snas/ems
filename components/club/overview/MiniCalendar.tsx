"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { dayKey, type ClubOverview } from "@/lib/clubs/overview";
import { Widget } from "./Widget";

const pad = (n: number) => String(n).padStart(2, "0");
const monthName = new Intl.DateTimeFormat("en-IN", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const dayName = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

/** Month view with the club's event days marked; pick a day to list them. */
export function MiniCalendar({
  dates,
  className,
}: {
  dates: ClubOverview["dates"];
  className?: string;
}) {
  const [today] = useState(() => dayKey(Date.now()));
  const [picked, setPicked] = useState(today);
  const [[year, month], setMonth] = useState(() => [
    Number(today.slice(0, 4)),
    Number(today.slice(5, 7)) - 1,
  ]);

  const spans = useMemo(
    () =>
      dates.map((e) => ({
        ...e,
        from: dayKey(e.start),
        to: dayKey(e.end ?? e.start),
      })),
    [dates]
  );
  const on = (day: string) => spans.filter((e) => e.from <= day && day <= e.to);

  const first = new Date(Date.UTC(year, month, 1));
  const blanks = (first.getUTCDay() + 6) % 7; // weeks start on Monday
  const length = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const move = (by: number) => {
    const d = new Date(Date.UTC(year, month + by, 1));
    setMonth([d.getUTCFullYear(), d.getUTCMonth()]);
  };
  const list = on(picked);

  return (
    <Widget
      title={monthName.format(first)}
      className={className}
      action={
        <div className="flex gap-1">
          <button
            type="button"
            className="og-icon-btn"
            aria-label="Previous month"
            onClick={() => move(-1)}
          >
            <ChevronLeft className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            className="og-icon-btn"
            aria-label="Next month"
            onClick={() => move(1)}
          >
            <ChevronRight className="size-4" aria-hidden />
          </button>
        </div>
      }
    >
      <div className="grid grid-cols-7 gap-y-1 text-center text-xs">
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
          <span key={i} aria-hidden className="text-[var(--og-paper-muted)]">
            {d}
          </span>
        ))}
        {Array.from({ length }, (_, i) => {
          const day = `${year}-${pad(month + 1)}-${pad(i + 1)}`;
          const n = on(day).length;
          return (
            <button
              key={day}
              type="button"
              onClick={() => setPicked(day)}
              aria-pressed={picked === day}
              aria-current={day === today ? "date" : undefined}
              aria-label={`${dayName.format(new Date(day))}, ${n} event${n === 1 ? "" : "s"}`}
              style={i === 0 ? { gridColumnStart: blanks + 1 } : undefined}
              className={`relative mx-auto grid size-8 place-items-center rounded-lg tabular-nums focus-visible:outline-2 focus-visible:outline-[var(--og-violet-2)] ${
                picked === day
                  ? "bg-[var(--og-violet-ink)] font-semibold text-white"
                  : day === today
                    ? "font-semibold ring-1 ring-[var(--og-line-strong)] ring-inset"
                    : "hover:bg-[var(--og-paper-2)]"
              }`}
            >
              {i + 1}
              {n > 0 && (
                <span
                  className={`absolute bottom-1 size-1 rounded-full ${picked === day ? "bg-white" : "bg-[var(--og-chart)]"}`}
                />
              )}
            </button>
          );
        })}
      </div>
      <div
        aria-live="polite"
        className="mt-4 border-t border-[var(--og-paper-line)] pt-3 text-sm"
      >
        {list.length === 0 ? (
          <p className="text-[var(--og-paper-muted)]">
            No events on {dayName.format(new Date(picked))}.
          </p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {list.slice(0, 3).map((e) => (
              <li key={e.id}>
                <Link
                  href={`/club/event/${e.id}`}
                  className="block truncate font-medium hover:underline"
                >
                  {e.name}
                </Link>
              </li>
            ))}
            {list.length > 3 && (
              <li className="text-xs text-[var(--og-paper-muted)]">
                and {list.length - 3} more
              </li>
            )}
          </ul>
        )}
      </div>
    </Widget>
  );
}
