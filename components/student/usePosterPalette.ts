"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  fallbackPalette,
  loadPalette,
  type Palette,
} from "@/lib/utils/palette";
import type { Mode } from "@/lib/utils/mesh";

/**
 * Palette of the poster at `url` (seeded fallback until/unless it reads), and
 * whether the read has finished either way. `settled` is false only while a
 * poster is still loading.
 */
export function usePosterPaletteState(
  url: string | null,
  seed: string
): { palette: Palette; settled: boolean } {
  // `palette: null` = this poster could not be read (CORS, 404, decode).
  const [read, setRead] = useState<{
    url: string;
    palette: Palette | null;
  } | null>(null);
  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    loadPalette(url)
      .then((palette) => !cancelled && setRead({ url, palette }))
      .catch(() => !cancelled && setRead({ url, palette: null }));
    return () => {
      cancelled = true;
    };
  }, [url]);
  const fallback = useMemo(() => fallbackPalette(seed), [seed]);
  const mine = read && read.url === url ? read : null;
  return {
    palette: mine?.palette ?? fallback,
    settled: !url || mine !== null,
  };
}

/** Palette of the poster at `url`; seeded fallback until/unless it reads. */
export function usePosterPalette(url: string | null, seed: string): Palette {
  return usePosterPaletteState(url, seed).palette;
}

/** Follows the site's `dark` class on <html> (set by the theme toggle). */
export function useThemeMode(): Mode {
  const dark = useSyncExternalStore(
    (notify) => {
      const mo = new MutationObserver(notify);
      mo.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["class"],
      });
      return () => mo.disconnect();
    },
    () => document.documentElement.classList.contains("dark"),
    () => true
  );
  return dark ? "dark" : "light";
}
