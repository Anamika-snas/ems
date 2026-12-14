/**
 * tests/nebula.test.ts
 *
 * Nebula clouds and stars behind the event page (lib/utils/nebula.ts), and
 * the queue of skies the layer shows (components/student/nebula-scenes.ts).
 */

import { describe, it, expect } from "vitest";
import {
  BEAT,
  createNebula,
  makeBrights,
  makeStars,
  regionColors,
  seedOf,
  starTile,
} from "@/lib/utils/nebula";
import { srgbToOklab, toneColors, type Lab } from "@/lib/utils/mesh";
import {
  lineUp,
  type Scene,
  type Spec,
} from "@/components/student/nebula-scenes";

const PAL = [
  "hsl(265 70% 55%)",
  "hsl(315 65% 45%)",
  "hsl(290 60% 35%)",
  "hsl(200 60% 45%)",
  "hsl(30 75% 50%)",
];
const W = 96;
const H = 60;

function render(
  mode: "dark" | "light",
  seed: number,
  regions: Lab[] = regionColors(toneColors(PAL, mode)),
  layer: 0 | 1 = 0
) {
  const out = new Uint8ClampedArray(W * H * 4);
  createNebula(W, H, { regions, mode, seed, layer }).rows(out, 0, H);
  return out;
}

/** Mean alpha (0..255) in a box given in 0..1 of the picture. */
function gasIn(
  out: Uint8ClampedArray,
  x0: number,
  y0: number,
  x1: number,
  y1: number
) {
  let sum = 0;
  let n = 0;
  for (let y = Math.floor(y0 * H); y < Math.floor(y1 * H); y++)
    for (let x = Math.floor(x0 * W); x < Math.floor(x1 * W); x++) {
      sum += out[(y * W + x) * 4 + 3];
      n++;
    }
  return sum / n;
}

describe("createNebula", () => {
  it("draws the same sky for the same seed, another for another", () => {
    const a = render("dark", 7);
    expect(render("dark", 7)).toEqual(a);
    expect(render("dark", 8)).not.toEqual(a);
  });

  it("gives the same picture drawn in slices as in one go", () => {
    const whole = render("dark", 3);
    const sliced = new Uint8ClampedArray(W * H * 4);
    const nebula = createNebula(W, H, {
      regions: regionColors(toneColors(PAL, "dark")),
      mode: "dark",
      seed: 3,
    });
    for (let y = 0; y < H; y += 7) nebula.rows(sliced, y, Math.min(H, y + 7));
    expect(sliced).toEqual(whole);
  });

  it("blends its coarse grid with no seam along any grid line", () => {
    // The slow parts of the picture are worked out every few pixels and
    // blended in between. A slip there would show as a step that repeats at
    // the grid's spacing, so: no column (or row) position may stand out.
    const w = 144;
    const h = 96;
    const out = new Uint8ClampedArray(w * h * 4);
    createNebula(w, h, {
      regions: regionColors(toneColors(PAL, "dark")),
      mode: "dark",
      seed: 5,
    }).rows(out, 0, h);
    const gas = (x: number, y: number) => out[(y * w + x) * 4 + 3];
    for (let every = 2; every <= 8; every++) {
      const across = Array.from({ length: every }, () => ({ sum: 0, n: 0 }));
      const down = Array.from({ length: every }, () => ({ sum: 0, n: 0 }));
      for (let y = 1; y < h; y++)
        for (let x = 1; x < w; x++) {
          across[x % every].sum += Math.abs(gas(x, y) - gas(x - 1, y));
          across[x % every].n++;
          down[y % every].sum += Math.abs(gas(x, y) - gas(x, y - 1));
          down[y % every].n++;
        }
      for (const buckets of [across, down]) {
        const steps = buckets.map((b) => b.sum / b.n);
        expect(Math.max(...steps)).toBeLessThan(Math.min(...steps) * 1.25);
      }
    }
  });

  it("leaves open space: far more gas in the gas regions than outside", () => {
    // Averaged over several skies: any one sky is free to drift.
    let rich = 0;
    let empty = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const out = render("dark", seed * 977);
      // Regions 1 (top-left) and 3 (centre) hold gas …
      rich +=
        gasIn(out, 0.02, 0.1, 0.3, 0.45) + gasIn(out, 0.42, 0.35, 0.72, 0.7);
      // … regions 2 (top-right) and 4 (bottom-left) are the open space.
      empty += gasIn(out, 0.72, 0, 1, 0.3) + gasIn(out, 0, 0.72, 0.3, 1);
    }
    expect(rich).toBeGreaterThan(empty * 1.8);
  });

  it("makes the haze layer thinner than the cloud layer", () => {
    const regions = regionColors(toneColors(PAL, "dark"));
    let clouds = 0;
    let haze = 0;
    for (let seed = 1; seed <= 4; seed++) {
      clouds += gasIn(render("dark", seed * 31, regions, 0), 0, 0, 1, 1);
      haze += gasIn(render("dark", seed * 31, regions, 1), 0, 0, 1, 1);
    }
    expect(haze).toBeLessThan(clouds);
    expect(haze).toBeGreaterThan(0);
  });

  it("turns thin yellow gas toward red in the dark theme only", () => {
    // One yellow for every region, so any change of hue is the renderer's.
    const yellow = srgbToOklab(214, 178, 40);
    const base = Math.atan2(yellow[2], yellow[1]);
    const hues = (mode: "dark" | "light") => {
      const out = render(mode, 11, [yellow, yellow, yellow, yellow, yellow]);
      const thin: number[] = [];
      const thick: number[] = [];
      for (let o = 0; o < out.length; o += 4) {
        const alpha = out[o + 3];
        if (alpha < 40) continue; // too faint to read a hue from
        const [, a, b] = srgbToOklab(out[o], out[o + 1], out[o + 2]);
        (alpha < 110 ? thin : alpha > 200 ? thick : []).push(Math.atan2(b, a));
      }
      const mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;
      expect(thin.length).toBeGreaterThan(20);
      expect(thick.length).toBeGreaterThan(20);
      return { thin: mean(thin), thick: mean(thick) };
    };
    const dark = hues("dark");
    // Thin gas: well toward red (a smaller hue angle). Thick gas: the yellow.
    expect(dark.thin).toBeLessThan(dark.thick - 0.2);
    expect(Math.abs(dark.thick - base)).toBeLessThan(0.25);
    const light = hues("light");
    expect(Math.abs(light.thin - light.thick)).toBeLessThan(0.08);
  });
});

describe("regionColors", () => {
  it("gives the strongest colours to the gas regions 1, 3 and 5", () => {
    const c = toneColors(PAL, "dark");
    expect(regionColors(c)).toEqual([c[0], c[3], c[1], c[4], c[2]]);
  });

  it("copes with a short palette", () => {
    const c = toneColors(PAL.slice(0, 2), "dark");
    expect(regionColors(c)).toHaveLength(5);
    expect(regionColors([])).toHaveLength(5);
  });
});

describe("stars", () => {
  it("keeps tile stars small, faint-to-bright and inside the tile", () => {
    const stars = makeStars(42, 200, 400);
    expect(makeStars(42, 200, 400)).toEqual(stars);
    for (const s of stars) {
      expect(s.x).toBeGreaterThanOrEqual(3);
      expect(s.x).toBeLessThanOrEqual(397);
      expect(s.y).toBeGreaterThanOrEqual(3);
      expect(s.y).toBeLessThanOrEqual(397);
      // No star in a repeating tile is big enough to be picked out.
      expect(s.r).toBeLessThanOrEqual(0.9);
      expect(s.a).toBeGreaterThan(0);
      expect(s.a).toBeLessThanOrEqual(1);
    }
  });

  it("spreads the bright stars out and gives rays to the biggest", () => {
    const brights = makeBrights(9, 30, 6);
    expect(brights).toHaveLength(30);
    expect(makeBrights(9, 30, 6)).toEqual(brights);
    for (const [i, a] of brights.entries()) {
      expect(a.x).toBeGreaterThan(0);
      expect(a.x).toBeLessThan(1);
      expect(a.y).toBeGreaterThan(0);
      expect(a.y).toBeLessThan(1);
      for (const b of brights.slice(i + 1))
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(0.1);
    }
    const flares = brights.filter((b) => b.flare);
    expect(flares).toHaveLength(6);
    const smallestFlare = Math.min(...flares.map((b) => b.r));
    for (const b of brights.filter((x) => !x.flare))
      expect(b.r).toBeLessThanOrEqual(smallestFlare);
  });

  it("times every twinkle in whole beats, so the stars change together", () => {
    for (const b of makeBrights(9, 30, 6)) {
      expect(Number.isInteger(b.steps)).toBe(true);
      expect(b.steps).toBeGreaterThan(0);
      // The dip takes a quarter of the round, one step a beat.
      expect(b.period).toBeCloseTo(b.steps * 4 * BEAT, 9);
      expect(b.period).toBeGreaterThan(2);
      expect(b.period).toBeLessThan(8);
      expect(b.delay).toBeLessThanOrEqual(0);
      const beats = b.delay / BEAT;
      expect(Math.abs(beats - Math.round(beats))).toBeLessThan(1e-9);
    }
    // The ones with rays are big enough for quick steps to show: slow only.
    for (const b of makeBrights(9, 30, 6).filter((x) => x.flare))
      expect(b.period).toBeGreaterThanOrEqual(4.5);
    // Not all at one pace.
    expect(
      new Set(makeBrights(9, 30, 6).map((b) => b.steps)).size
    ).toBeGreaterThan(3);
  });

  it("draws a tile of faint stars as one SVG picture", () => {
    const stars = makeStars(42, 24, 400);
    const svg = starTile(stars, 400);
    const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
    expect(doc.querySelector("parsererror")).toBeNull();
    const root = doc.documentElement;
    expect(root.getAttribute("width")).toBe("400");
    expect(root.getAttribute("height")).toBe("400");
    const glows = [...doc.querySelectorAll("radialGradient")].map((g) => g.id);
    expect(glows.length).toBeGreaterThan(0);
    const dots = [...doc.querySelectorAll("circle")];
    expect(dots).toHaveLength(24);
    for (const [i, dot] of dots.entries()) {
      // Each star where `makeStars` put it, filled with a glow that exists.
      expect(Number(dot.getAttribute("cx"))).toBeCloseTo(stars[i].x, 1);
      expect(Number(dot.getAttribute("cy"))).toBeCloseTo(stars[i].y, 1);
      expect(Number(dot.getAttribute("opacity"))).toBeCloseTo(stars[i].a, 2);
      const fill = /^url\(#(.+)\)$/.exec(dot.getAttribute("fill") ?? "");
      expect(glows).toContain(fill?.[1]);
    }
    expect(starTile([], 64)).toContain('width="64"');
  });

  it("seeds by event id", () => {
    expect(seedOf("event-a")).toBe(seedOf("event-a"));
    expect(seedOf("event-a")).not.toBe(seedOf("event-b"));
    expect(seedOf("")).toBeGreaterThanOrEqual(0);
  });
});

describe("lineUp (which skies are on screen)", () => {
  const spec = (key: string, tag = "a"): Spec => ({
    id: `${key}·${tag}`,
    key,
    palette: PAL,
    themed: false,
    mode: "dark",
    lite: false,
    tall: false,
  });
  const scene = (s: Spec, ready: boolean, swap = false): Scene => ({
    spec: s,
    ready,
    swap,
  });

  it("starts the first sky without a crossfade", () => {
    const first = spec("e1");
    expect(lineUp([], first)).toEqual([scene(first, false, false)]);
  });

  it("returns the very same list when the sky is already there", () => {
    const list = [scene(spec("e1"), false)];
    expect(lineUp(list, spec("e1"))).toBe(list);
  });

  it("fades a re-tinted sky in over the one showing", () => {
    const old = scene(spec("e1", "seeded"), true);
    const next = lineUp([old], spec("e1", "poster"));
    expect(next).toEqual([old, scene(spec("e1", "poster"), false, true)]);
  });

  it("drops a half-drawn sky nobody wants any more", () => {
    const showing = scene(spec("e1", "dark"), true);
    const pending = scene(spec("e1", "light"), false, true);
    // Theme flipped back before the light sky was drawn.
    expect(lineUp([showing, pending], spec("e1", "dark"))).toEqual([showing]);
    // …or on to a third look.
    expect(lineUp([showing, pending], spec("e1", "poster"))).toEqual([
      showing,
      scene(spec("e1", "poster"), false, true),
    ]);
  });

  it("waits while another event's sky is still fading out", () => {
    const leaving = [scene(spec("e1"), true)];
    expect(lineUp(leaving, spec("e2"))).toBe(leaving);
  });
});
