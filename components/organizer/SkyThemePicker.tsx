"use client";

import { Check, ImageIcon } from "lucide-react";
import { SKY_THEMES, skySwatch } from "@/lib/events/sky-themes";

/**
 * The club's colour pick for its event page: a few themes, or "From poster"
 * (the default: colours are read from the poster). Students see the pick as
 * the sky behind the event page. Controlled: `value` is a theme key or null.
 */
export function SkyThemePicker({
  value,
  onChange,
  disabled = false,
}: {
  value: string | null;
  onChange: (key: string | null) => void;
  disabled?: boolean;
}) {
  const option =
    "group relative flex w-[84px] flex-col items-center gap-1.5 rounded-xl border p-2 text-xs transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--og-accent,#8b5cf6)] disabled:pointer-events-none disabled:opacity-50";
  const idle =
    "border-[var(--og-line-strong)] hover:border-[var(--og-text)] hover:-translate-y-px";
  const on =
    "border-[var(--og-text)] bg-[var(--og-line)] ring-2 ring-[var(--og-accent,#8b5cf6)]";

  return (
    <div
      role="radiogroup"
      aria-label="Event page colours"
      className="flex flex-wrap gap-2.5"
    >
      <button
        type="button"
        role="radio"
        aria-checked={value === null}
        disabled={disabled}
        onClick={() => onChange(null)}
        className={`${option} ${value === null ? on : idle}`}
      >
        <span className="flex size-10 items-center justify-center rounded-full border border-dashed border-[var(--og-line-strong)] text-[var(--og-muted)]">
          <ImageIcon className="size-4" aria-hidden />
        </span>
        <span className="leading-tight">From poster</span>
        {value === null && <Tick />}
      </button>
      {SKY_THEMES.map((t) => {
        const picked = value === t.key;
        return (
          <button
            key={t.key}
            type="button"
            role="radio"
            aria-checked={picked}
            disabled={disabled}
            onClick={() => onChange(t.key)}
            className={`${option} ${picked ? on : idle}`}
          >
            <span
              className="size-10 rounded-full shadow-sm"
              style={{ backgroundImage: skySwatch(t) }}
              aria-hidden
            />
            <span className="leading-tight">{t.label}</span>
            {picked && <Tick />}
          </button>
        );
      })}
    </div>
  );
}

function Tick() {
  return (
    <span className="absolute right-1 top-1 flex size-4 items-center justify-center rounded-full bg-[var(--og-text)] text-[var(--og-bg,#000)]">
      <Check className="size-3" aria-hidden />
    </span>
  );
}
