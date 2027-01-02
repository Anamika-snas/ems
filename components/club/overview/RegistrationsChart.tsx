"use client";

import { useState } from "react";
import { Widget } from "./Widget";

const fmt = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const label = (day: string) => fmt.format(new Date(day));

/** A round axis top that halves to a whole number. */
export function axisTop(max: number) {
  if (max <= 2) return 2;
  const step = 10 ** Math.floor(Math.log10(max));
  const top = [1, 2, 4, 6, 8, 10].map((m) => m * step).find((n) => n >= max)!;
  return top % 2 ? top + 1 : top;
}

/** Registrations received per day, last 7 or 30 days. */
export function RegistrationsChart({
  trend,
  className,
}: {
  trend: { day: string; count: number }[];
  className?: string;
}) {
  const [days, setDays] = useState<7 | 30>(30);
  const [active, setActive] = useState<number | null>(null);
  const data = trend.slice(-days);
  const total = data.reduce((n, d) => n + d.count, 0);
  const top = axisTop(Math.max(...data.map((d) => d.count)));
  const hit = active === null ? null : data[active];

  return (
    <Widget
      title="Registrations per day"
      className={className}
      action={
        <div className="og-seg" role="group" aria-label="Period">
          {([7, 30] as const).map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={days === d}
              onClick={() => {
                setDays(d);
                setActive(null);
              }}
            >
              {d} days
            </button>
          ))}
        </div>
      }
    >
      <p className="text-3xl font-semibold tracking-[-0.02em]">
        {total.toLocaleString("en-IN")}
        <span className="ml-2 text-sm font-normal tracking-normal text-[var(--og-paper-muted)]">
          in the last {days} days
        </span>
      </p>

      <div className="mt-5 flex min-h-44 flex-1 gap-3">
        <div
          aria-hidden
          className="flex flex-col justify-between text-right text-[11px] leading-none text-[var(--og-paper-muted)] tabular-nums"
        >
          <span>{top.toLocaleString("en-IN")}</span>
          <span>{(top / 2).toLocaleString("en-IN")}</span>
          <span>0</span>
        </div>
        <div
          className="relative my-[5px] flex flex-1 border-b border-[var(--og-line-strong)]"
          onPointerLeave={() => setActive(null)}
        >
          <span className="absolute inset-x-0 top-0 h-px bg-[var(--og-paper-line)]" />
          <span className="absolute inset-x-0 top-1/2 h-px bg-[var(--og-paper-line)]" />
          {data.map((d, i) => (
            <div
              key={d.day}
              className="relative flex h-full flex-1 items-end justify-center px-px"
              onPointerEnter={() => setActive(i)}
              onPointerDown={() => setActive(i)}
            >
              <span
                className="block w-full max-w-6 rounded-t bg-[var(--og-chart)] transition-opacity"
                style={{
                  height: `${(d.count / top) * 100}%`,
                  opacity: active === null || active === i ? 1 : 0.45,
                }}
              />
            </div>
          ))}
          {hit && (
            <div
              className="pointer-events-none absolute -top-2 z-10 rounded-lg border border-[var(--og-line-strong)] bg-[var(--og-ink-2)] px-3 py-1.5 text-xs whitespace-nowrap shadow-lg"
              style={{
                left: `${((active! + 0.5) / data.length) * 100}%`,
                transform: `translateX(-${((active! + 0.5) / data.length) * 100}%)`,
              }}
            >
              <strong className="font-semibold">{hit.count}</strong>{" "}
              <span className="text-[var(--og-paper-muted)]">
                on {label(hit.day)}
              </span>
            </div>
          )}
        </div>
      </div>
      <div
        aria-hidden
        className="mt-1.5 flex justify-between pl-7 text-[11px] text-[var(--og-paper-muted)]"
      >
        <span>{label(data[0].day)}</span>
        <span>{label(data[Math.floor(data.length / 2)].day)}</span>
        <span>Today</span>
      </div>

      {/* A table ignores sr-only's 1px width, so the wrapper carries it. */}
      <div className="sr-only">
        <table>
          <caption>Registrations per day, last {days} days</caption>
          <tbody>
            {data.map((d) => (
              <tr key={d.day}>
                <th scope="row">{label(d.day)}</th>
                <td>{d.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Widget>
  );
}
