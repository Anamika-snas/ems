/**
 * The four seasons behind the site: one lake through the year, seen from four
 * shores, by day (light theme) and by night (dark theme). The same small boat
 * is in every picture.
 *
 *   spring   moored under a weeping cherry      night: a lantern left burning
 *   summer   out on the water at golden hour    night: afterglow and fireflies
 *   autumn   pulled up among copper trees       night: the last ember of dusk
 *   winter   snowed in beside the ice           night: moon over the peak
 *
 * The pictures are original paintings made for this site (cook/seasons). Each
 * comes as a far and a near layer, a tall version for phones, and a small map
 * that tells the engine where there is mist, water and give in the branches.
 * The plain pictures are put on the page by pictures.css; this file is about
 * how they move.
 */

import type { Season } from "@/lib/student/season";

export type SkyMode = "light" | "dark";
export type SkyName = `${Season}-${SkyMode}`;

type Colour = [number, number, number];

export type SkyLook = {
  /** Colour of the drifting mist. */
  mist: Colour;
  /** Colour of the light on ripples and ice. */
  glint: Colour;
  /** Amounts: mist, water movement, light on the ripples, star twinkle. */
  air: [number, number, number, number];
  /** How far branches and grass give in the wind (share of the width). */
  sway: number;
  bits: {
    /** 0 petals and leaves, 1 snow, 2 fireflies, 3 seeds in the light. */
    kind: 0 | 1 | 2 | 3;
    count: number;
    /** Share of them that pass in front of the near layer. */
    infront: number;
    /** Heights per second, widths per second, size as a share of the height. */
    fall: number;
    drift: number;
    size: number;
    tint: Colour;
  };
  sprites?: string;
};

const petals = {
  kind: 0,
  infront: 0.4,
  fall: 0.042,
  drift: 0.011,
  size: 0.0115,
} as const;
const leaves = {
  kind: 0,
  infront: 0.45,
  fall: 0.05,
  drift: 0.013,
  size: 0.0215,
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
    air: [0.9, 0.0085, 0, 0],
    sway: 0.0062,
    bits: { ...petals, count: 15, tint: [1, 0.97, 0.98] },
    sprites: "/season/petals.webp",
  },
  "spring-dark": {
    mist: [0.36, 0.3, 0.46],
    glint: [1, 0.62, 0.3],
    air: [0.8, 0.008, 0.22, 0.8],
    sway: 0.0056,
    bits: { ...petals, count: 12, tint: [0.66, 0.5, 0.74] },
    sprites: "/season/petals.webp",
  },
  "summer-light": {
    mist: [0.99, 0.94, 0.82],
    glint: [1, 0.82, 0.48],
    air: [0.55, 0.0105, 0.5, 0],
    sway: 0.0072,
    bits: {
      kind: 3,
      count: 16,
      infront: 0.5,
      fall: 0.013,
      drift: 0.006,
      size: 0.0036,
      tint: [0.6, 0.48, 0.26],
    },
  },
  "summer-dark": {
    mist: [0.4, 0.3, 0.27],
    glint: [1, 0.52, 0.2],
    air: [0.55, 0.0095, 0.32, 0.9],
    sway: 0.006,
    bits: {
      kind: 2,
      count: 14,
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
    air: [1.05, 0.0065, 0, 0],
    sway: 0.0048,
    bits: { ...leaves, count: 9, tint: [1, 0.96, 0.92] },
    sprites: "/season/leaves.webp",
  },
  "autumn-dark": {
    mist: [0.42, 0.24, 0.24],
    glint: [1, 0.5, 0.24],
    air: [0.85, 0.006, 0, 0],
    sway: 0.0044,
    bits: { ...leaves, count: 8, tint: [0.66, 0.44, 0.4] },
    sprites: "/season/leaves.webp",
  },
  "winter-light": {
    mist: [0.93, 0.95, 0.98],
    glint: [1, 1, 1],
    air: [1, 0, 0, 0],
    sway: 0.003,
    bits: { ...snow, count: 96, tint: [0.98, 0.99, 1] },
  },
  "winter-dark": {
    mist: [0.26, 0.36, 0.56],
    glint: [0.72, 0.84, 1],
    air: [0.85, 0, 0.16, 1],
    sway: 0.0028,
    bits: { ...snow, count: 104, tint: [0.78, 0.87, 1] },
  },
};

export type Layer = "far" | "near" | "tall";
export const fileOf = (name: SkyName, layer: Layer, type: "avif" | "webp") =>
  `/season/${name}-${layer}.${type}`;
export const mapOf = (name: SkyName) => `/season/${name}-map.webp`;
