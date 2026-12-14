/**
 * lib/events/sky-themes.ts
 *
 * Colour themes a club can pick for its event page. The pick sets the sky
 * behind the page (and the card tints) that students see when they open the
 * event; with no pick, the colours come from the poster.
 *
 * Stored as `events.theme_colors.sky` (a key from SKY_THEMES). No migration:
 * `theme_colors` is an existing jsonb column.
 */

import type { Palette } from "@/lib/utils/palette";

export type SkyTheme = {
  key: string;
  label: string;
  /**
   * Five `hsl()` colours, strongest first: the first three are the big
   * clouds (top-left, centre, bottom-right), the last two the faint ones.
   */
  palette: Palette;
};

export const SKY_THEMES: readonly SkyTheme[] = [
  {
    key: "aurora",
    label: "Aurora",
    palette: [
      "hsl(268 72% 56%)",
      "hsl(312 68% 54%)",
      "hsl(188 62% 46%)",
      "hsl(228 62% 50%)",
      "hsl(290 52% 46%)",
    ],
  },
  {
    key: "sunset",
    label: "Sunset",
    palette: [
      "hsl(14 88% 56%)",
      "hsl(338 72% 54%)",
      "hsl(38 92% 54%)",
      "hsl(358 70% 50%)",
      "hsl(24 80% 50%)",
    ],
  },
  {
    key: "ocean",
    label: "Ocean",
    palette: [
      "hsl(205 80% 50%)",
      "hsl(186 72% 44%)",
      "hsl(226 70% 54%)",
      "hsl(196 70% 46%)",
      "hsl(214 66% 46%)",
    ],
  },
  {
    key: "forest",
    label: "Forest",
    palette: [
      "hsl(150 62% 40%)",
      "hsl(170 58% 38%)",
      "hsl(96 52% 44%)",
      "hsl(140 50% 36%)",
      "hsl(120 44% 38%)",
    ],
  },
  {
    key: "rose",
    label: "Rose",
    palette: [
      "hsl(336 78% 58%)",
      "hsl(352 72% 56%)",
      "hsl(300 58% 54%)",
      "hsl(320 66% 50%)",
      "hsl(344 60% 50%)",
    ],
  },
  {
    key: "ember",
    label: "Ember",
    palette: [
      "hsl(2 80% 52%)",
      "hsl(24 92% 54%)",
      "hsl(44 90% 52%)",
      "hsl(350 70% 46%)",
      "hsl(12 76% 48%)",
    ],
  },
  {
    key: "royal",
    label: "Royal",
    palette: [
      "hsl(248 70% 56%)",
      "hsl(272 66% 54%)",
      "hsl(214 72% 52%)",
      "hsl(260 58% 48%)",
      "hsl(236 60% 48%)",
    ],
  },
  {
    key: "gold",
    label: "Gold",
    palette: [
      "hsl(44 90% 52%)",
      "hsl(32 86% 52%)",
      "hsl(54 84% 50%)",
      "hsl(26 78% 48%)",
      "hsl(40 70% 46%)",
    ],
  },
];

/** The key inside `events.theme_colors` that holds the club's pick. */
export const SKY_KEY = "sky";

/** The theme a club picked, from an event's `theme_colors`; null if none. */
export function skyThemeOf(themeColors: unknown): SkyTheme | null {
  if (!themeColors || typeof themeColors !== "object") return null;
  const key = (themeColors as Record<string, unknown>)[SKY_KEY];
  if (typeof key !== "string") return null;
  return SKY_THEMES.find((t) => t.key === key) ?? null;
}

/**
 * `theme_colors` with the club's pick set (or cleared with null). Other keys
 * are kept. Returns null when nothing is left, so an event that never had a
 * theme stays untouched.
 */
export function withSkyTheme(
  themeColors: unknown,
  key: string | null
): Record<string, string> | null {
  const next: Record<string, string> = {};
  if (themeColors && typeof themeColors === "object") {
    for (const [k, v] of Object.entries(themeColors)) {
      if (k !== SKY_KEY && typeof v === "string") next[k] = v;
    }
  }
  if (key && SKY_THEMES.some((t) => t.key === key)) next[SKY_KEY] = key;
  return Object.keys(next).length ? next : null;
}

/** CSS gradient for a theme's swatch in the picker. */
export function skySwatch(theme: SkyTheme): string {
  const [a, b, c] = theme.palette;
  return `linear-gradient(135deg, ${a} 0%, ${b} 55%, ${c} 100%)`;
}
