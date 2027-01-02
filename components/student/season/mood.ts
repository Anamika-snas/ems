/**
 * What is special about the lake right now, worked out from the clock in India
 * alone: the light of the hour, a rainy or misty day, and festival lights. It
 * is laid over the season's painting by sky-gl.ts, on moving skies only.
 *
 * The weather is scenery, not a forecast: nothing is asked for over the
 * network, and everyone sees the same on the same day.
 */

import { seasonOf } from "@/lib/student/season";
import type { SkyName } from "./scenes";

export const WEATHERS = ["clear", "mist", "rain"] as const;
export const FESTIVALS = [
  "diwali",
  "christmas",
  "newyear",
  "holi",
  "tricolour",
] as const;
export type Weather = (typeof WEATHERS)[number];
export type Festival = (typeof FESTIVALS)[number];

type Colour = [number, number, number];
export type Mood = {
  /** Colour of the light, times the painting. By day as bright as white. */
  light: Colour;
  weather: Weather;
  festival: Festival | null;
  /** Colours of the strings of lamps; none when there is no feast tonight. */
  lamps: [Colour, Colour, Colour] | null;
  /** Holi: the colours of the petals. */
  petals: [Colour, Colour, Colour] | null;
  /** Clay lamps on the water. */
  diyas: number;
};

const LAMPS: Partial<Record<Festival, [Colour, Colour, Colour]>> = {
  diwali: [
    [1, 0.56, 0.16],
    [1, 0.74, 0.34],
    [1, 0.42, 0.1],
  ],
  christmas: [
    [1, 0.78, 0.44],
    [1, 0.2, 0.14],
    [0.24, 0.86, 0.34],
  ],
  newyear: [
    [0.72, 0.84, 1],
    [1, 0.86, 0.58],
    [0.8, 0.74, 1],
  ],
  tricolour: [
    [1, 0.44, 0.1],
    [1, 0.97, 0.9],
    [0.16, 0.8, 0.26],
  ],
};

const POWDER: [Colour, Colour, Colour] = [
  [1, 0.22, 0.5],
  [1, 0.8, 0.15],
  [0.2, 0.72, 0.62],
];

/** First day, and how many days. Moving feasts: the day before until the day after. */
const YEARLY: [string, number, Festival][] = [
  ["01-01", 1, "newyear"],
  ["01-26", 1, "tricolour"],
  ["08-15", 1, "tricolour"],
  ["12-24", 3, "christmas"],
  ["12-31", 1, "newyear"],
];
// shortcut: known until 2030, add the next years' dates then.
const MOVING: [string, number, Festival][] = [
  ["2027-03-21", 3, "holi"],
  ["2027-10-28", 3, "diwali"],
  ["2028-03-10", 3, "holi"],
  ["2028-10-16", 3, "diwali"],
  ["2029-02-28", 3, "holi"],
  ["2029-11-04", 3, "diwali"],
  ["2030-03-19", 3, "holi"],
  ["2030-10-25", 3, "diwali"],
];

/** One week of each season. */
const WEEK: Record<string, Weather[]> = {
  spring: ["clear", "clear", "mist", "clear", "clear", "rain", "clear"],
  summer: ["clear", "rain", "clear", "rain", "clear", "mist", "rain"],
  autumn: ["mist", "clear", "clear", "rain", "clear", "mist", "clear"],
  winter: ["clear", "mist", "clear", "clear", "mist", "clear", "clear"],
};

const DAY = 864e5;
const brightness = ([r, g, b]: Colour) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const mix = (a: Colour, b: Colour, t: number) =>
  a.map((v, i) => v + (b[i] - v) * t) as Colour;
const ease = (from: number, to: number, v: number) =>
  Math.min(1, Math.max(0, (v - from) / (to - from)));

export function festivalOn(date: Date): Festival | null {
  // India is five and a half hours ahead of UTC, all year.
  const today = Math.floor((date.getTime() + 198e5) / DAY);
  const year = new Date(today * DAY).getUTCFullYear();
  const hit = [
    ...MOVING,
    ...YEARLY.map(([day, ...rest]) => [`${year}-${day}`, ...rest] as const),
  ].find(([first, days]) => {
    const since = today - Date.parse(`${first}T00:00Z`) / DAY;
    return since >= 0 && since < days;
  });
  return hit ? hit[2] : null;
}

/** `pick` overrules what the day would bring (the preview outside production). */
export function moodOf(
  name: SkyName,
  date: Date = new Date(),
  pick: string | null = null
): Mood {
  const [season, mode] = name.split("-");
  const night = mode === "dark";
  const india = date.getTime() + 198e5;
  const hour = (india / 36e5) % 24;
  const festival =
    FESTIVALS.find((f) => f === pick) ?? (pick ? null : festivalOn(date));
  let weather =
    WEATHERS.find((w) => w === pick) ??
    (pick || festival
      ? "clear"
      : WEEK[seasonOf(date)][Math.floor(india / DAY) % 7]);
  // No rain on a frozen lake.
  if (weather === "rain" && season === "winter") weather = "mist";

  let light: Colour = [1, 1, 1];
  if (night)
    // From dusk on it gets a little darker and bluer until midnight.
    light = mix(
      light,
      [0.8, 0.86, 0.98],
      hour < 6 ? 1 : hour < 12 ? 0 : ease(19, 23.5, hour)
    );
  else {
    // Golden in the morning and the evening, neutral at noon.
    const gold = Math.max(1 - ease(6.5, 9.5, hour), ease(15.5, 17.8, hour));
    light = mix(light, [1.1, 0.985, 0.82], gold);
    const b = brightness(light);
    light = light.map((v) => v / b) as Colour;
  }
  return {
    light,
    weather,
    festival,
    lamps: (night && festival && LAMPS[festival]) || null,
    petals: festival === "holi" ? POWDER : null,
    diyas: night && festival === "diwali" && season !== "winter" ? 22 : 0,
  };
}
