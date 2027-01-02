/**
 * One lake, four seasons, eight lights. Every picture shows the same place
 * from the same spot: the twin peak, an old cherry tree at the left edge, the
 * boathouse with its jetty and lantern, and a small violet boat.
 *
 *            by day (light theme)              by night (dark theme)
 *   spring   morning mist, cherry blossom      violet dusk, lantern lit
 *   summer   golden late afternoon             last coral light, fireflies
 *   autumn   copper and ochre, falling leaves  embers of a sunset, mist
 *   winter   low sun on fresh snow             full moon beside the peak
 *
 * The paintings are made by cook/seasons-v2. Each comes as a wide and an
 * upright picture and a small map that tells the engine what may move. The
 * plain pictures are put on the page by pictures.css; this file is about how
 * they move, and is the place to tune it.
 */

import type { Season } from "@/lib/student/season";

export type SkyMode = "light" | "dark";
export type SkyName = `${Season}-${SkyMode}`;

type Colour = [number, number, number];

type Place = [number, number, number, number];

export type SkyLook = {
  /** Colour of the drifting mist. */
  mist: Colour;
  /** Colour of the light on ripples and ice. */
  glint: Colour;
  /** Amounts: mist, water movement, light on the ripples, star twinkle. */
  air: [number, number, number, number];
  /** How far leaves and grass give in the wind (share of the width). */
  sway: number;
  /** The middle of the boat, and how far it bobs (share of the height). */
  boat: [number, number];
  bob: number;
  /** How much the lantern and the window flicker; 0 by day. */
  flicker: number;
  bits: {
    /** 0 petals and leaves, 1 snow, 2 fireflies, 3 seeds in the light. */
    kind: 0 | 1 | 2 | 3;
    count: number;
    /** Share of them that pass in front of leaves and grass. */
    infront: number;
    /** Snow: heights a second. Petals, leaves, seeds: lives a second. */
    fall: number;
    /** Snow: widths a second. The others: widths a life. */
    drift: number;
    /** Share of the height. */
    size: number;
    tint: Colour;
  };
  sprites?: string;
};

/** Where the lantern and the window are in every painting. */
export const LAMPS: Place = [0.697, 0.681, 0.912, 0.606];

const petals = {
  kind: 0,
  infront: 0.4,
  fall: 0.045,
  drift: 0.42,
  size: 0.011,
} as const;
const leaves = {
  kind: 0,
  infront: 0.4,
  fall: 0.055,
  drift: 0.4,
  size: 0.019,
} as const;
const snow = {
  kind: 1,
  infront: 0.45,
  fall: 0.036,
  drift: 0.0055,
  size: 0.0033,
} as const;

export const LOOKS: Record<SkyName, SkyLook> = {
  "spring-light": {
    mist: [0.96, 0.92, 0.93],
    glint: [1, 0.93, 0.88],
    air: [0.9, 0.0075, 0, 0],
    sway: 0.0032,
    boat: [0.867, 0.785],
    bob: 0.0014,
    flicker: 0,
    bits: { ...petals, count: 16, tint: [1, 0.97, 0.98] },
    sprites: "/season/petals.webp",
  },
  "spring-dark": {
    mist: [0.36, 0.3, 0.46],
    glint: [1, 0.62, 0.3],
    air: [0.8, 0.007, 0.22, 0.8],
    sway: 0.003,
    boat: [0.867, 0.785],
    bob: 0.0014,
    flicker: 0.35,
    bits: { ...petals, count: 12, tint: [0.66, 0.5, 0.74] },
    sprites: "/season/petals.webp",
  },
  "summer-light": {
    mist: [0.99, 0.94, 0.82],
    glint: [1, 0.9, 0.7],
    air: [0.5, 0.009, 0.4, 0],
    sway: 0.0036,
    boat: [0.796, 0.84],
    bob: 0.0022,
    flicker: 0,
    bits: {
      kind: 3,
      count: 14,
      infront: 0.5,
      fall: 0.06,
      drift: 0.07,
      size: 0.0036,
      tint: [0.6, 0.5, 0.3],
    },
  },
  "summer-dark": {
    mist: [0.4, 0.3, 0.27],
    glint: [1, 0.52, 0.2],
    air: [0.5, 0.008, 0.32, 0.9],
    sway: 0.003,
    boat: [0.796, 0.84],
    bob: 0.0022,
    flicker: 0.35,
    bits: {
      kind: 2,
      count: 18,
      infront: 0.5,
      fall: 0,
      drift: 0,
      size: 0.0125,
      tint: [1, 0.78, 0.3],
    },
  },
  "autumn-light": {
    mist: [0.98, 0.9, 0.78],
    glint: [1, 0.88, 0.66],
    air: [0.8, 0.006, 0, 0],
    sway: 0.0028,
    boat: [0.918, 0.768],
    bob: 0.0012,
    flicker: 0,
    bits: { ...leaves, count: 11, tint: [1, 0.96, 0.92] },
    sprites: "/season/leaves.webp",
  },
  "autumn-dark": {
    mist: [0.42, 0.24, 0.24],
    glint: [1, 0.5, 0.24],
    air: [0.85, 0.006, 0.25, 0.7],
    sway: 0.0026,
    boat: [0.918, 0.768],
    bob: 0.0012,
    flicker: 0.4,
    bits: { ...leaves, count: 8, tint: [0.66, 0.44, 0.4] },
    sprites: "/season/leaves.webp",
  },
  "winter-light": {
    mist: [0.93, 0.95, 0.98],
    glint: [1, 1, 1],
    air: [0.9, 0, 0.12, 0],
    sway: 0.0012,
    boat: [0.875, 0.781],
    bob: 0,
    flicker: 0,
    bits: { ...snow, count: 84, tint: [0.98, 0.99, 1] },
  },
  "winter-dark": {
    mist: [0.26, 0.36, 0.56],
    glint: [0.72, 0.84, 1],
    air: [0.85, 0, 0.2, 1],
    sway: 0.0012,
    boat: [0.875, 0.781],
    bob: 0,
    flicker: 0.35,
    bits: { ...snow, count: 92, tint: [0.78, 0.87, 1] },
  },
};

export type Shape = "wide" | "tall";
export const fileOf = (name: SkyName, shape: Shape, type: "avif" | "webp") =>
  `/season/lake-${name}-${shape}.${type}`;
export const mapOf = (name: SkyName) => `/season/lake-${name}-map.webp`;
