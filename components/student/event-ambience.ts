"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { Palette } from "@/lib/utils/palette";

/**
 * The event sky's on/off switch.
 *
 * The sky (a nebula in the poster's colours) is drawn by the app frame, behind
 * the top bar and the sidebar, so it can keep fading out after an event page
 * has gone. The page and the frame are far apart in the tree, so they talk
 * through this small store: the open event page calls `openAmbience`, and
 * `closeAmbience` when it leaves; the frame listens with `useAmbience`.
 */

export type Ambience = {
  /** Which event is open (its id). Also seeds the shape of the clouds. */
  key: string;
  palette: Palette;
  /** The club picked these colours (they are not read from the poster). */
  themed: boolean;
};

let current: Ambience | null = null;
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((listener) => listener());
const samePalette = (a: Palette, b: Palette) =>
  a.length === b.length && a.every((colour, i) => colour === b[i]);

/** Turn the sky on for an event, or re-tint it when its colours change. */
export function openAmbience(key: string, palette: Palette, themed = false) {
  if (
    current &&
    current.key === key &&
    current.themed === themed &&
    samePalette(current.palette, palette)
  )
    return;
  current = { key, palette: [...palette], themed };
  emit();
}

/**
 * Turn the sky off. With a `key`, only if that event is the one showing: a
 * page that is leaving must not switch off the sky of the page that replaced
 * it.
 */
export function closeAmbience(key?: string) {
  if (!current || (key !== undefined && current.key !== key)) return;
  current = null;
  emit();
}

export function getAmbience() {
  return current;
}

export function subscribeAmbience(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The open event's sky, or null when no event page is open. */
export function useAmbience() {
  return useSyncExternalStore(subscribeAmbience, getAmbience, () => null);
}

/** How long to wait for a slow poster before going up in seeded colours. */
const POSTER_GRACE_MS = 900;

/**
 * Called by the event page. The sky opens once the event is known (`key`) and
 * its poster colours have settled, and closes when the page unmounts or shows
 * another event. A poster that takes too long does not hold it back: the
 * seeded colours go up, and the sky re-tints when the poster arrives.
 */
export function useEventAmbience(
  key: string | null,
  palette: Palette,
  settled: boolean,
  themed = false
) {
  const [waited, setWaited] = useState<string | null>(null);
  useEffect(() => {
    if (!key) return;
    const timer = setTimeout(() => setWaited(key), POSTER_GRACE_MS);
    return () => clearTimeout(timer);
  }, [key]);

  const ready = key !== null && (settled || waited === key);
  // By value: a new array with the same colours is not a change.
  const colours = palette.join("|");

  useEffect(() => {
    if (key && ready) openAmbience(key, colours.split("|"), themed);
  }, [key, ready, colours, themed]);

  useEffect(() => {
    if (!key) return;
    return () => closeAmbience(key);
  }, [key]);
}
