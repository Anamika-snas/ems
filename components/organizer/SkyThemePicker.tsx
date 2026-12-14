"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ImageIcon, Loader2, Sparkles } from "lucide-react";
import {
  CUSTOM_KEY,
  SKY_THEMES,
  closestTheme,
  customTheme,
  skySwatch,
} from "@/lib/events/sky-themes";
import { loadPalette } from "@/lib/utils/palette";

/**
 * The club's colour pick for its event page: a few themes, its own three
 * colours, or "From poster" (the default: colours are read from the poster).
 * Students see the pick as the sky behind the event page. Controlled:
 * `value` is a theme key, "custom" or null.
 *
 * `onCustomColors` follows the colour field while it is dragged (cheap to
 * handle: state only); `onCustomCommit` says the colour is settled (the
 * browser's colour dialog closed), the moment to save it.
 */
export function SkyThemePicker({
  value,
  onChange,
  customColors,
  onCustomColors,
  onCustomCommit,
  posterUrl = null,
  disabled = false,
}: {
  value: string | null;
  onChange: (key: string | null) => void;
  /** Three `#rrggbb`: the club's own colours. */
  customColors: readonly string[];
  onCustomColors: (colors: string[]) => void;
  onCustomCommit?: (colors: string[]) => void;
  /** The event's poster, for "Match my poster". */
  posterUrl?: string | null;
  disabled?: boolean;
}) {
  const option =
    "group relative flex w-[84px] flex-col items-center gap-1.5 rounded-xl border p-2 text-xs transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--og-accent,#8b5cf6)] disabled:pointer-events-none disabled:opacity-50";
  const idle =
    "border-[var(--og-line-strong)] hover:border-[var(--og-text)] hover:-translate-y-px";
  const on =
    "border-[var(--og-text)] bg-[var(--og-line)] ring-2 ring-[var(--og-accent,#8b5cf6)]";

  const custom = value === CUSTOM_KEY;
  const setColor = (i: number, hex: string) =>
    customColors.map((c, at) => (at === i ? hex : c));

  return (
    <div>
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
        <button
          type="button"
          role="radio"
          aria-checked={custom}
          disabled={disabled}
          onClick={() => onChange(CUSTOM_KEY)}
          className={`${option} ${custom ? on : idle}`}
        >
          <span
            className="size-10 rounded-full shadow-sm"
            style={{ backgroundImage: skySwatch(customTheme(customColors)) }}
            aria-hidden
          />
          <span className="leading-tight">Custom</span>
          {custom && <Tick />}
        </button>
      </div>

      {custom && (
        <div className="mt-3 rounded-xl border border-[var(--og-line-strong)] p-3">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5">
            {customColors.map((hex, i) => (
              <ColorField
                key={i}
                label={`Colour ${i + 1}`}
                value={hex}
                disabled={disabled}
                onLive={(next) => onCustomColors(setColor(i, next))}
                onCommit={(next) => onCustomCommit?.(setColor(i, next))}
              />
            ))}
          </div>
          <p className="og-sub mt-2 text-xs">
            Pick three colours. The sky is painted from them.
          </p>
        </div>
      )}

      {posterUrl && (
        <MatchPoster
          key={posterUrl}
          posterUrl={posterUrl}
          disabled={disabled}
          onMatch={(key) => onChange(key)}
        />
      )}
    </div>
  );
}

/** One round colour field. `onCommit` fires when the browser's dialog closes. */
function ColorField({
  label,
  value,
  disabled,
  onLive,
  onCommit,
}: {
  label: string;
  value: string;
  disabled: boolean;
  onLive: (hex: string) => void;
  onCommit: (hex: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  // React's onChange follows every step of the drag (the "input" event); the
  // browser's own "change" event is the one that says the choice is done.
  const commit = useRef(onCommit);
  useEffect(() => {
    commit.current = onCommit;
  });
  useEffect(() => {
    const el = input.current;
    if (!el) return;
    const done = () => commit.current(el.value);
    el.addEventListener("change", done);
    return () => el.removeEventListener("change", done);
  }, []);

  return (
    <label className="flex items-center gap-2 text-xs">
      <input
        ref={input}
        type="color"
        value={value}
        disabled={disabled}
        aria-label={label}
        onChange={(e) => onLive(e.target.value)}
        className="size-9 cursor-pointer appearance-none rounded-full border border-[var(--og-line-strong)] bg-transparent p-0 disabled:cursor-not-allowed disabled:opacity-50 [&::-moz-color-swatch]:rounded-full [&::-moz-color-swatch]:border-0 [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:rounded-full [&::-webkit-color-swatch]:border-0"
      />
      <span>
        <span className="block leading-tight">{label}</span>
        <span className="og-sub block font-mono uppercase leading-tight">
          {value}
        </span>
      </span>
    </label>
  );
}

/**
 * "Match my poster": reads the poster's colours and picks the built-in theme
 * closest to them. Says so when there is nothing to match.
 */
function MatchPoster({
  posterUrl,
  disabled,
  onMatch,
}: {
  posterUrl: string;
  disabled: boolean;
  onMatch: (key: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  // The parent keys this by poster: a new poster starts afresh, and an answer
  // for the old one is dropped.
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const match = async () => {
    setBusy(true);
    setMessage(null);
    let theme: ReturnType<typeof closestTheme> = null;
    let failed = false;
    try {
      theme = closestTheme(await loadPalette(posterUrl));
    } catch {
      failed = true;
    }
    if (!alive.current) return;
    setBusy(false);
    if (theme) {
      onMatch(theme.key);
      setMessage(`Matched your poster: ${theme.label}.`);
    } else {
      setMessage(
        failed
          ? "Couldn't read the poster's colours. Pick a theme yourself."
          : "Your poster has no strong colour to match. Pick a theme yourself."
      );
    }
  };

  return (
    <div className="mt-3 flex flex-wrap items-center gap-3">
      <button
        type="button"
        className="og-ghost"
        disabled={disabled || busy}
        onClick={() => void match()}
      >
        {busy ? (
          <Loader2 className="size-4 animate-spin" aria-hidden />
        ) : (
          <Sparkles className="size-4" aria-hidden />
        )}
        Match my poster
      </button>
      <p role="status" className="og-sub text-xs">
        {message}
      </p>
    </div>
  );
}

function Tick() {
  return (
    <span className="absolute right-1 top-1 flex size-4 items-center justify-center rounded-full bg-[var(--og-text)] text-[var(--og-ink)]">
      <Check className="size-3" aria-hidden />
    </span>
  );
}
