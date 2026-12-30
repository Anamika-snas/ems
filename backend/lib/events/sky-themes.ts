/**
 * lib/events/sky-themes.ts
 *
 * Colour themes a club can pick for its event page. The pick sets the sky
 * behind the page (and the card tints) that students see when they open the
 * event; with no pick, the colours come from the poster.
 *
 * Stored as `events.theme_colors.sky`: a key from SKY_THEMES, or "custom" with
 * the club's own three colours in `theme_colors.skyColors`. No migration:
 * `theme_colors` is an existing jsonb column.
 */

import { toneColors, type Lab } from "@/lib/utils/mesh";
import { hsl, rgbToHsl, type Hsl, type Palette } from "@/lib/utils/palette";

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

/** `theme_colors.sky` for a palette the club mixed itself. */
export const CUSTOM_KEY = "custom";
/** Where that palette lives: three `#rrggbb` colours, comma-separated. */
export const CUSTOM_COLORS_KEY = "skyColors";
/** The colours the custom picker starts with. */
export const DEFAULT_CUSTOM_COLORS: readonly string[] = [
  "#8b5cf6",
  "#ec4899",
  "#22d3ee",
];

const HEX = /^#[0-9a-f]{6}$/i;

/**
 * `#rrggbb` in lower case, or null. Strict on purpose: `theme_colors` is
 * stored data, and nothing but a plain six-digit colour may reach the sky or
 * a style attribute.
 */
export function parseHex(value: unknown): string | null {
  return typeof value === "string" && HEX.test(value)
    ? value.toLowerCase()
    : null;
}

/** Exactly three valid colours, or null. */
function parseColors(raw: unknown): string[] | null {
  const parts = Array.isArray(raw)
    ? raw
    : typeof raw === "string"
      ? raw.split(",")
      : null;
  if (!parts || parts.length !== 3) return null;
  const colors = parts.map(parseHex);
  return colors.every((c): c is string => c !== null) ? colors : null;
}

const hexToHsl = (hex: string): Hsl => {
  const n = parseInt(hex.slice(1), 16);
  return rgbToHsl((n >> 16) & 255, (n >> 8) & 255, n & 255);
};

const turn = (c: Hsl, degrees: number): Hsl => ({
  ...c,
  h: (c.h + degrees + 360) % 360,
});

/**
 * A theme from the club's own colours (three `#rrggbb`; anything unreadable
 * falls back to the picker's starting colour). The three are the big clouds;
 * the two faint ones are the first and last turned a little, so the sky has
 * the same shape as the built-in ones.
 */
export function customTheme(colors: readonly string[]): SkyTheme {
  const [a, b, c] = [0, 1, 2].map((i) =>
    hexToHsl(parseHex(colors[i]) ?? DEFAULT_CUSTOM_COLORS[i])
  );
  return {
    key: CUSTOM_KEY,
    label: "Custom",
    palette: [a, b, c, turn(a, -24), turn(c, 24)].map(hsl),
  };
}

/** The theme for a picker value: a built-in key, or "custom" + colours. */
export function resolveSky(
  key: string | null | undefined,
  customColors?: readonly string[]
): SkyTheme | null {
  if (key === CUSTOM_KEY) return customTheme(customColors ?? []);
  return SKY_THEMES.find((t) => t.key === key) ?? null;
}

const record = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : null;

/** The theme a club picked, from an event's `theme_colors`; null if none. */
export function skyThemeOf(themeColors: unknown): SkyTheme | null {
  const stored = record(themeColors);
  if (!stored) return null;
  const key = stored[SKY_KEY];
  if (typeof key !== "string") return null;
  if (key === CUSTOM_KEY) {
    const colors = parseColors(stored[CUSTOM_COLORS_KEY]);
    return colors ? customTheme(colors) : null;
  }
  return SKY_THEMES.find((t) => t.key === key) ?? null;
}

/**
 * The club's own three colours from `theme_colors`, or the picker's starting
 * colours when it has none (so the picker always has something to show).
 */
export function customColorsOf(themeColors: unknown): string[] {
  return (
    parseColors(record(themeColors)?.[CUSTOM_COLORS_KEY]) ?? [
      ...DEFAULT_CUSTOM_COLORS,
    ]
  );
}

/**
 * `theme_colors` with the club's pick set (or cleared with null). Other keys
 * are kept. For "custom", `customColors` are the three `#rrggbb` colours
 * (the starting colours if left out); a pick that cannot be read is cleared.
 * Returns null when nothing is left, so an event that never had a theme
 * stays untouched.
 */
export function withSkyTheme(
  themeColors: unknown,
  key: string | null,
  customColors: readonly string[] = DEFAULT_CUSTOM_COLORS
): Record<string, string> | null {
  const next: Record<string, string> = {};
  const stored = record(themeColors);
  if (stored) {
    for (const [k, v] of Object.entries(stored)) {
      if (k !== SKY_KEY && k !== CUSTOM_COLORS_KEY && typeof v === "string")
        next[k] = v;
    }
  }
  if (key === CUSTOM_KEY) {
    const colors = parseColors(customColors);
    if (colors) {
      next[SKY_KEY] = CUSTOM_KEY;
      next[CUSTOM_COLORS_KEY] = colors.join(",");
    }
  } else if (key && SKY_THEMES.some((t) => t.key === key)) {
    next[SKY_KEY] = key;
  }
  return Object.keys(next).length ? next : null;
}

/** CSS gradient for a theme's swatch in the picker. */
export function skySwatch(theme: SkyTheme): string {
  const [a, b, c] = theme.palette;
  return `linear-gradient(135deg, ${a} 0%, ${b} 55%, ${c} 100%)`;
}

/** Style variables a card sets so it can wear the event's colours. */
export function skyCardStyle(
  themeColors: unknown
): Record<string, string> | undefined {
  const theme = skyThemeOf(themeColors);
  if (!theme) return undefined;
  const [one, two, three] = theme.palette;
  return { "--card-sky-1": one, "--card-sky-2": two, "--card-sky-3": three };
}

// ── "match my poster" ─────────────────────────────────────────────────────

/** Below this average colourfulness (OKLab chroma) a poster has no hue. */
const NEUTRAL = 0.03;
/** The poster's three strongest colours count 1, 0.8 and 0.6. */
const WEIGHTS = [1, 0.8, 0.6];

const apart = (a: Lab, b: Lab) =>
  Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** How far `from`'s strongest colours are from the nearest colour in `to`. */
function gap(from: Lab[], to: Lab[]): number {
  let sum = 0;
  let total = 0;
  for (let i = 0; i < Math.min(WEIGHTS.length, from.length); i++) {
    let nearest = Infinity;
    for (const colour of to)
      nearest = Math.min(nearest, apart(from[i], colour));
    sum += WEIGHTS[i] * nearest;
    total += WEIGHTS[i];
  }
  return total ? sum / total : 0;
}

/**
 * The built-in theme whose colours sit closest to a poster's, looked at the
 * way the sky shows them (toned for the dark theme, in OKLab). Both ways: a
 * theme must have the poster's colours, and the poster the theme's, so a
 * wide rainbow of a theme does not win every time. Null for a poster with no
 * colour to match (black and white).
 */
export function closestTheme(posterPalette: Palette): SkyTheme | null {
  const poster = toneColors(posterPalette, "dark");
  const strongest = poster.slice(0, WEIGHTS.length);
  if (strongest.length === 0) return null;
  const chroma =
    strongest.reduce((sum, [, a, b]) => sum + Math.hypot(a, b), 0) /
    strongest.length;
  if (chroma < NEUTRAL) return null;

  let best: SkyTheme | null = null;
  let bestGap = Infinity;
  for (const theme of SKY_THEMES) {
    const colours = toneColors(theme.palette, "dark");
    const score = gap(poster, colours) + gap(colours, poster);
    if (score < bestGap) {
      best = theme;
      bestGap = score;
    }
  }
  return best;
}
