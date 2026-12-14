/**
 * Nebula clouds and stars for the event page sky.
 *
 * The clouds are a still picture, drawn once per event: gas in five colour
 * regions (the poster's colours), torn into cloud shapes by layered noise,
 * with dark lanes and bright cores. The page then moves the picture with CSS
 * transforms, so nothing is redrawn while it animates.
 *
 * The five regions sit where they do in the Unicorn Studio scene this copies
 * ("5-Point Mesh Gradient (Remix)"): 1 top-left, 2 top-right, 3 centre,
 * 4 bottom-left, 5 bottom-right, with 2 and 4 left almost empty so the sky
 * has open space in two corners.
 *
 * Pure maths, no DOM.
 */

import { writeOklab, type Lab, type Mode } from "./mesh";

/** Small seeded generator (mulberry32): same seed, same sky. */
export function prng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stable 32-bit seed from text (an event id), FNV-1a. */
export function seedOf(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Gradient (Perlin) noise, about -1..1, from a seeded table. */
function perlin(rand: () => number) {
  const p = new Uint8Array(512);
  const order = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  for (let i = 0; i < 512; i++) p[i] = order[i & 255];
  // 16 directions, turned off the axes so the grid never shows.
  const gx = new Float64Array(16);
  const gy = new Float64Array(16);
  for (let k = 0; k < 16; k++) {
    const angle = ((k + 0.5) / 16) * Math.PI * 2;
    gx[k] = Math.cos(angle);
    gy[k] = Math.sin(angle);
  }
  return (x: number, y: number) => {
    const xf = Math.floor(x);
    const yf = Math.floor(y);
    const xi = xf & 255;
    const yi = yf & 255;
    const dx = x - xf;
    const dy = y - yf;
    const u = dx * dx * dx * (dx * (dx * 6 - 15) + 10);
    const v = dy * dy * dy * (dy * (dy * 6 - 15) + 10);
    const aa = p[p[xi] + yi] & 15;
    const ab = p[p[xi] + yi + 1] & 15;
    const ba = p[p[xi + 1] + yi] & 15;
    const bb = p[p[xi + 1] + yi + 1] & 15;
    const n00 = gx[aa] * dx + gy[aa] * dy;
    const n10 = gx[ba] * (dx - 1) + gy[ba] * dy;
    const n01 = gx[ab] * dx + gy[ab] * (dy - 1);
    const n11 = gx[bb] * (dx - 1) + gy[bb] * (dy - 1);
    const top = n00 + u * (n10 - n00);
    const bottom = n01 + u * (n11 - n01);
    return (top + v * (bottom - top)) * 1.4142;
  };
}

const clamp01 = (n: number) => (n < 0 ? 0 : n > 1 ? 1 : n);
const smooth = (lo: number, hi: number, x: number) => {
  const t = clamp01((x - lo) / (hi - lo));
  return t * t * (3 - 2 * t);
};

// Where the five regions sit (0..1 of the picture), and how much gas each
// holds. Regions 2 and 4 are nearly empty: that is the open space.
const POINTS: [number, number][] = [
  [0.16, 0.28],
  [0.85, 0.15],
  [0.58, 0.52],
  [0.15, 0.85],
  [0.78, 0.8],
];
const GAS = [1, 0.12, 1, 0.08, 0.84];
// Strongest poster colours go to the gas-rich regions (1, 3, 5).
const COLOR_OF = [0, 3, 1, 4, 2];

/** Poster colours (strongest first) → one colour per region, regions 1..5. */
export function regionColors(colors: Lab[]): Lab[] {
  return COLOR_OF.map((i) => colors[i % colors.length] ?? [0.5, 0, 0]);
}

const SOFT = 0.07; // keeps a region's peak from going singular
const WARP = 0.34; // how far the big swirl pushes things around
const CURL = 0.2; // finer swirl inside the clouds
const FREQ = 2.9; // cloud size: higher = smaller puffs
const DUST = 0.5; // how dark the dust patches get
const EMBER = 0.66; // radians thin yellow gas turns toward red (dark theme)

// Most of the picture changes slowly from one pixel to the next: the swirl,
// the blend of the five regions, the dust, the broad shape of the puffs.
// Those are worked out on a grid, every GRID pixels, and blended in between;
// only the puffs' fine detail is worked out for each pixel. Same picture, a
// fraction of the sums.
const GRID = 3;
const FIELDS = 10; // numbers kept per grid point
const BROAD = 2; // octaves of the puffs that go on the grid

export type NebulaOptions = {
  /** One OKLab colour per region, regions 1..5 (see `regionColors`). */
  regions: Lab[];
  mode: Mode;
  seed: number;
  /** 0: the cloud masses. 1: a thinner haze that lies over them. */
  layer?: 0 | 1;
};

/**
 * A nebula picture of `w`×`h` pixels. `rows(out, y0, y1)` fills those rows of
 * an RGBA buffer, so a caller can draw it in slices without blocking. Call it
 * top to bottom. Alpha is how much gas there is: the sky colour behind shows
 * through the rest.
 */
export function createNebula(
  w: number,
  h: number,
  { regions, mode, seed, layer = 0 }: NebulaOptions
) {
  const rand = prng(seed ^ (layer ? 0x9e3779b9 : 0));
  const noise = perlin(rand);
  const off = Array.from({ length: 12 }, () => rand() * 89);
  const jitter = prng(seed + 17 + layer);
  const aspect = w / h;
  const dark = mode === "dark";
  const haze = layer === 1;
  const freq = haze ? FREQ * 0.62 : FREQ;
  const octaves = haze ? 4 : 5;

  const n = POINTS.length;
  const px = new Float64Array(n);
  const py = new Float64Array(n);
  const pg = new Float64Array(n);
  const pl = new Float64Array(n);
  const pa = new Float64Array(n);
  const pb = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const c = regions[i] ?? [0.5, 0, 0];
    px[i] = POINTS[i][0] * aspect;
    py[i] = POINTS[i][1];
    pg[i] = GAS[i];
    pl[i] = c[0];
    pa[i] = c[1];
    pb[i] = c[2];
  }

  /** Layered noise; each octave is turned and doubled. About -0.5..0.5. */
  const fbm = (x: number, y: number, count: number) => {
    let sum = 0;
    let amp = 0.5;
    let total = 0;
    for (let i = 0; i < count; i++) {
      sum += amp * noise(x, y);
      total += amp;
      amp *= 0.5;
      const nx = x * 1.6 - y * 1.2 + 11.3;
      y = x * 1.2 + y * 1.6 + 5.7;
      x = nx;
    }
    return sum / total;
  };
  /**
   * Octaves `from` up to `to` of that same layered noise, as a plain weighted
   * sum: the puffs are worked out in two parts, broad (grid) and fine (pixel).
   */
  const octavesOf = (x: number, y: number, from: number, to: number) => {
    let sum = 0;
    let amp = 0.5;
    for (let i = 0; i < to; i++) {
      if (i >= from) sum += amp * noise(x, y);
      amp *= 0.5;
      const nx = x * 1.6 - y * 1.2 + 11.3;
      y = x * 1.2 + y * 1.6 + 5.7;
      x = nx;
    }
    return sum;
  };
  const puffWeight = 1 - Math.pow(0.5, octaves);

  // Two grid rows at a time: the ones above and below the pixel row in hand.
  const cols = Math.floor((w - 1) / GRID) + 2;
  let above = new Float64Array(cols * FIELDS);
  let below = new Float64Array(cols * FIELDS);
  let aboveRow = -1;
  let belowRow = -1;
  const line = new Float64Array(cols * FIELDS);

  /** The slow parts of the picture along grid row `j`. */
  const gridRow = (j: number, into: Float64Array) => {
    const v = (j * GRID + 0.5) / h;
    for (let i = 0, at = 0; i < cols; i++, at += FIELDS) {
      const u = ((i * GRID + 0.5) / w) * aspect;

      // Big slow swirl: push the sample point around so no region stays
      // round.
      const ax = fbm(u * 1.05 + off[0], v * 1.05 + off[1], 3);
      const ay = fbm(u * 1.05 + off[2], v * 1.05 + off[3], 3);
      const qx = u + WARP * ax;
      const qy = v + WARP * ay;

      // Colour and amount of gas here: an inverse-distance blend of the
      // five regions, in OKLab so mixes stay clean.
      let sw = 0;
      let gas = 0;
      let cw = 0;
      let L = 0;
      let A = 0;
      let B = 0;
      for (let p = 0; p < n; p++) {
        const dx = qx - px[p];
        const dy = qy - py[p];
        const d2 = dx * dx + dy * dy + SOFT;
        const k = 1 / (d2 * Math.sqrt(d2));
        sw += k;
        gas += k * pg[p];
        // Empty regions barely tint the mix.
        const c = k * (pg[p] + 0.04);
        cw += c;
        L += c * pl[p];
        A += c * pa[p];
        B += c * pb[p];
      }
      A /= cw;
      B /= cw;

      // Finer curl: where the puffs and the dust are looked up.
      const bx = fbm(qx * 2.3 + off[4], qy * 2.3 + off[5], 2);
      const by = fbm(qx * 2.3 + off[6], qy * 2.3 + off[7], 2);
      const rx = qx + CURL * bx;
      const ry = qy + CURL * by;

      // How yellow the gas is here (see the ember turn below).
      let yellow = 0;
      if (dark) {
        const hue = Math.atan2(B, A);
        yellow = smooth(0.96, 1.66, hue) * (1 - smooth(2.0, 2.44, hue));
      }

      into[at] = ax;
      into[at + 1] = gas / sw;
      into[at + 2] = L / cw;
      into[at + 3] = A;
      into[at + 4] = B;
      into[at + 5] = rx;
      into[at + 6] = ry;
      // Soft dark dust patches.
      into[at + 7] = fbm(rx * 1.3 + off[10], ry * 1.3 + off[11], 3);
      into[at + 8] = yellow;
      // The broad shape of the puffs.
      into[at + 9] = octavesOf(
        rx * freq + off[8],
        ry * freq + off[9],
        0,
        BROAD
      );
    }
  };

  const rows = (out: Uint8ClampedArray, y0: number, y1: number) => {
    for (let y = y0; y < y1; y++) {
      // Blend the grid rows above and below into this pixel row.
      const j = Math.floor(y / GRID);
      if (aboveRow !== j) {
        if (belowRow === j) {
          [above, below] = [below, above];
          belowRow = -1;
        } else gridRow(j, above);
        aboveRow = j;
      }
      if (belowRow !== j + 1) {
        gridRow(j + 1, below);
        belowRow = j + 1;
      }
      const ty = (y - j * GRID) / GRID;
      for (let k = 0; k < line.length; k++)
        line[k] = above[k] + ty * (below[k] - above[k]);

      let o = y * w * 4;
      for (let x = 0; x < w; x++, o += 4) {
        // …and the grid points left and right into this pixel.
        const i = Math.floor(x / GRID);
        const tx = (x - i * GRID) / GRID;
        const a = i * FIELDS;
        const b = a + FIELDS;
        const ax = line[a] + tx * (line[b] - line[a]);
        const gas = line[a + 1] + tx * (line[b + 1] - line[a + 1]);
        let L = line[a + 2] + tx * (line[b + 2] - line[a + 2]);
        let A = line[a + 3] + tx * (line[b + 3] - line[a + 3]);
        let B = line[a + 4] + tx * (line[b + 4] - line[a + 4]);
        const rx = line[a + 5] + tx * (line[b + 5] - line[a + 5]);
        const ry = line[a + 6] + tx * (line[b + 6] - line[a + 6]);
        const dust = line[a + 7] + tx * (line[b + 7] - line[a + 7]);
        const yellow = line[a + 8] + tx * (line[b + 8] - line[a + 8]);
        const broad = line[a + 9] + tx * (line[b + 9] - line[a + 9]);

        // The puffs themselves: smoke, not marble.
        const fine = octavesOf(
          rx * freq + off[8],
          ry * freq + off[9],
          BROAD,
          octaves
        );
        const puff = (broad + fine) / puffWeight;

        // Thick where a region is gas-rich, nothing where it is empty …
        let amount = smooth(0.44, 1.3, 0.5 + 1.45 * puff + (gas - 0.5) * 0.9);
        // … over a faint veil of thin gas that fills the gaps …
        const veil =
          (dark ? 0.36 : 0.5) *
          smooth(0.12, 0.8, gas) *
          clamp01(0.72 + 1.5 * ax + 0.9 * puff);
        amount += (1 - amount) * veil;
        // … with soft dark dust patches lying over it.
        amount *= 1 - DUST * smooth(0.02, 0.42, dust);
        if (haze) amount *= 0.55;

        const core = amount * amount * amount;
        let alpha: number;
        let chroma: number;
        if (dark) {
          // Dim yellow reads as olive mud. Let thin yellow gas cool into
          // amber and ember-red instead, the way a fire does; the bright
          // cores keep the poster's own gold.
          if (yellow > 0) {
            const turn = -EMBER * yellow * Math.pow(1 - amount, 1.2);
            const cos = Math.cos(turn);
            const sin = Math.sin(turn);
            const a2 = A * cos - B * sin;
            B = A * sin + B * cos;
            A = a2;
          }
          // Glowing gas on a dark sky: thin gas is dim, cores burn brighter
          // and a touch whiter.
          L = L * (0.56 + 0.44 * amount) + 0.11 * core;
          chroma = 1.04 - 0.16 * core;
          alpha = Math.pow(amount, 0.85) * 0.96;
        } else {
          // Coloured smoke on a pale sky: thin gas is a faint tint, cores
          // are deeper and richer.
          L = L + 0.045 * (1 - amount) - 0.03 * core;
          chroma = 0.84 + 0.3 * amount;
          alpha = Math.pow(amount, 0.9) * 0.9;
        }

        const d = (jitter() - 0.5) / 255;
        writeOklab(out, o, L, A * chroma, B * chroma, d);
        out[o + 3] = alpha * 255 + (jitter() - 0.5);
      }
    }
  };

  return { rows };
}

// ── stars ─────────────────────────────────────────────────────────────────

/**
 * The sky moves in small steps on one shared beat (seconds), never on every
 * frame. Each change makes the browser redraw, and blur again, whatever sits
 * over the sky; sixteen small changes a second look the same and cost a
 * fraction. (A sixteenth of a second, so the CSS times come out exact.)
 */
export const BEAT = 0.0625;
/** Stars with rays twinkle no faster than this (seconds a round): they are
 * big enough for a quick twinkle's steps to show. */
const FLARE_PERIOD = 4.5;

export type Star = {
  /** Position in the tile, px. */
  x: number;
  y: number;
  /** Radius, px. */
  r: number;
  /** Brightness 0..1. */
  a: number;
  /** -1 cool (blue-white) .. 1 warm. */
  warm: number;
};

/**
 * `count` faint stars for a square tile `size` px wide. Only specks: a tile
 * repeats across the screen, and a bright star that repeats is easy to spot,
 * so the bright ones are placed one by one (`makeBrights`).
 */
export function makeStars(
  seed: number,
  count: number,
  size: number,
  margin = 3
): Star[] {
  const rand = prng(seed);
  const span = size - margin * 2;
  return Array.from({ length: count }, () => {
    const big = Math.pow(rand(), 3);
    return {
      x: margin + rand() * span,
      y: margin + rand() * span,
      r: 0.4 + 0.5 * big,
      a: Math.min(1, 0.3 + 0.45 * rand() + 0.3 * big),
      warm: rand() * 2 - 1,
    };
  });
}

/** Star colour as an `r,g,b` list: mostly white, some warm, some cool. */
export const starRgb = (warm: number) =>
  warm > 0.55 ? "255,236,214" : warm < -0.5 ? "206,222,255" : "255,255,255";

/**
 * One tile of faint stars as an SVG picture, for a repeating CSS background:
 * sharp at any zoom, and one picture for the browser to draw however many
 * stars are in it.
 */
export function starTile(stars: Star[], size: number): string {
  const colours = [...new Set(stars.map((s) => starRgb(s.warm)))];
  const glows = colours.map(
    (rgb, i) =>
      `<radialGradient id="g${i}">` +
      `<stop offset="0" stop-color="rgb(${rgb})"/>` +
      `<stop offset=".48" stop-color="rgb(${rgb})" stop-opacity=".9"/>` +
      `<stop offset="1" stop-color="rgb(${rgb})" stop-opacity="0"/>` +
      `</radialGradient>`
  );
  const dots = stars.map(
    (s) =>
      `<circle cx="${s.x.toFixed(1)}" cy="${s.y.toFixed(1)}"` +
      ` r="${(s.r * 1.25).toFixed(2)}"` +
      ` fill="url(#g${colours.indexOf(starRgb(s.warm))})"` +
      ` opacity="${s.a.toFixed(2)}"/>`
  );
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">` +
    `<defs>${glows.join("")}</defs>${dots.join("")}</svg>`
  );
}

export type Bright = {
  /** Position 0..1 of the screen. */
  x: number;
  y: number;
  /** Core radius, px. */
  r: number;
  /**
   * Twinkle: seconds for one round (shine, dip, back) and the start offset.
   * The dip down takes a quarter of the round, in `steps` beats.
   */
  period: number;
  delay: number;
  steps: number;
  /** One of the few with four-point rays. */
  flare: boolean;
  /** -1 cool (blue-white) .. 1 warm. */
  warm: number;
};

/**
 * `count` bright stars spread over the screen so they never bunch up; the
 * `flares` biggest get rays.
 */
export function makeBrights(
  seed: number,
  count: number,
  flares: number
): Bright[] {
  const rand = prng(seed);
  const gap = 0.62 / Math.sqrt(Math.max(1, count));
  const out: Bright[] = [];
  for (let tries = 0; out.length < count && tries < count * 40; tries++) {
    const x = 0.02 + rand() * 0.96;
    const y = 0.03 + rand() * 0.94;
    const r = 0.85 + 1.05 * Math.pow(rand(), 2);
    // Whole beats, so every star changes on the same beat as the others.
    const steps = Math.round((2.8 + rand() * 4.6) / (4 * BEAT));
    const period = steps * 4 * BEAT;
    const delay = -Math.round((rand() * 8) / BEAT) * BEAT;
    const warm = rand() * 2 - 1;
    if (out.some((b) => Math.hypot(b.x - x, b.y - y) < gap)) continue;
    out.push({ x, y, r, period, delay, steps, flare: false, warm });
  }
  [...out]
    .sort((a, b) => b.r - a.r)
    .slice(0, flares)
    .forEach((b) => {
      b.flare = true;
      b.steps = Math.max(b.steps, Math.ceil(FLARE_PERIOD / (4 * BEAT)));
      b.period = b.steps * 4 * BEAT;
    });
  return out;
}
