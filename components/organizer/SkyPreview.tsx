"use client";

import { useEffect, useRef } from "react";
import { createNebula, regionColors, seedOf } from "@/lib/utils/nebula";
import { toneColors, type Mode } from "@/lib/utils/mesh";
import type { SkyTheme } from "@/lib/events/sky-themes";
import { usePosterPaletteState } from "@/components/student/usePosterPalette";

// A small still of the sky: the same clouds the event page draws, at a
// fraction of the size (the picture is the same at any size). No drift and no
// stars: this is only to judge the colours.
const W = 240;
const H = 150;
/** The sky between the clouds, per theme (see `--neb-space-*` in student.css). */
const SPACE: Record<Mode, string> = { dark: "#05040e", light: "#fdf6ee" };
/** What the page puts over the sky (`--neb-veil-light`): a thin pale wash. */
const VEIL: Record<Mode, string> = {
  dark: "transparent",
  light: "rgba(253, 246, 238, 0.12)",
};
/** Without a club pick, the light theme shows this painted picture. */
const LIGHT_SKY = "/sky/light-clouds.png";
/** The most often a tile is redrawn while a colour is being dragged, ms. */
const EVERY_MS = 150;

/**
 * What students will see behind the event, in the dark and the light theme,
 * for the club's current pick. `theme` null means "from poster": the
 * poster's colours (or, with no poster, the colours the page would make up).
 */
export function SkyPreview({
  theme,
  posterUrl,
  seed,
}: {
  theme: SkyTheme | null;
  posterUrl: string | null;
  /** The event's id, so the clouds take the same shapes as on the page. */
  seed: string;
}) {
  const poster = usePosterPaletteState(theme ? null : posterUrl, seed);
  const palette = theme ? theme.palette : poster.palette;
  return (
    <div
      role="img"
      aria-label="Preview of the event page colours, in the dark and the light theme"
      className="mt-4 grid max-w-[540px] grid-cols-2 gap-3"
    >
      {(["dark", "light"] as const).map((mode) => (
        <Tile
          key={mode}
          mode={mode}
          palette={palette}
          themed={theme !== null}
          seed={seed}
        />
      ))}
    </div>
  );
}

function Tile({
  mode,
  palette,
  themed,
  seed,
}: {
  mode: Mode;
  palette: string[];
  themed: boolean;
  seed: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const lastDraw = useRef(0);
  // The page paints its own cloud picture in the light theme, unless the
  // club picked colours.
  const picture = mode === "light" && !themed;
  const colours = palette.join("|");

  // Redraw when the colours change, but not more often than EVERY_MS: a
  // colour dragged in the browser's dialog changes many times a second.
  useEffect(() => {
    const el = canvas.current;
    if (!el || picture) return;
    const wait = Math.max(0, lastDraw.current + EVERY_MS - performance.now());
    const timer = setTimeout(() => {
      lastDraw.current = performance.now();
      draw(el, colours.split("|"), mode, seed);
    }, wait);
    return () => clearTimeout(timer);
  }, [colours, mode, picture, seed]);

  const ink = mode === "dark" ? "#ffffff" : "#1b1233";
  return (
    <div
      className="relative aspect-[8/5] overflow-hidden rounded-xl border border-[var(--og-line-strong)]"
      style={{ backgroundColor: SPACE[mode] }}
    >
      {picture ? (
        <div
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: `url(${LIGHT_SKY})` }}
        />
      ) : (
        <canvas
          ref={canvas}
          width={W}
          height={H}
          className="absolute inset-0 size-full"
        />
      )}
      <div className="absolute inset-0" style={{ background: VEIL[mode] }} />
      {/* A stand-in for the title, to judge the text against the colours. */}
      <div className="absolute inset-x-3 bottom-3 space-y-1.5" aria-hidden>
        <span
          className="block h-2 w-2/3 rounded-full"
          style={{ background: ink, opacity: 0.9 }}
        />
        <span
          className="block h-1.5 w-2/5 rounded-full"
          style={{ background: ink, opacity: 0.5 }}
        />
      </div>
      <span className="absolute left-2 top-2 rounded-full bg-black/45 px-2 py-0.5 text-[10px] font-medium capitalize text-white">
        {mode}
      </span>
    </div>
  );
}

function draw(
  canvas: HTMLCanvasElement,
  palette: string[],
  mode: Mode,
  seed: string
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const image = ctx.createImageData(W, H);
  createNebula(W, H, {
    regions: regionColors(toneColors(palette, mode)),
    mode,
    seed: seedOf(seed),
  }).rows(image.data, 0, H);
  ctx.putImageData(image, 0, 0);
}
