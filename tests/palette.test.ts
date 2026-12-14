/**
 * tests/palette.test.ts
 *
 * Poster palette extraction used by the event page backdrop.
 */

import { describe, it, expect } from "vitest";
import { buildPalette, fallbackPalette } from "@/lib/utils/palette";

/** RGBA buffer from [r,g,b,count] runs. */
function pixels(runs: [number, number, number, number][]) {
  const out: number[] = [];
  for (const [r, g, b, n] of runs)
    for (let i = 0; i < n; i++) out.push(r, g, b, 255);
  return out;
}

const hueOf = (c: string) => Number(/hsl\((\d+)/.exec(c)![1]);

describe("buildPalette", () => {
  it("always returns five colours", () => {
    expect(buildPalette(pixels([[220, 40, 40, 500]]))).toHaveLength(5);
    expect(buildPalette([])).toHaveLength(5);
  });

  it("leads with the poster's dominant hue", () => {
    const p = buildPalette(
      pixels([
        [230, 40, 40, 900], // red
        [40, 80, 230, 200], // blue
      ])
    );
    const h = hueOf(p[0]);
    expect(h < 15 || h > 345).toBe(true);
    expect(p.some((c) => Math.abs(hueOf(c) - 225) < 20)).toBe(true);
  });

  it("ignores white paper around the artwork", () => {
    const p = buildPalette(
      pixels([
        [255, 255, 255, 5000],
        [40, 200, 90, 300], // green
      ])
    );
    expect(Math.abs(hueOf(p[0]) - 140)).toBeLessThan(20);
  });

  it("keeps colours usable behind white text (not too light)", () => {
    const p = buildPalette(pixels([[255, 240, 120, 800]])); // pale yellow
    for (const c of p) {
      const l = Number(/(\d+)%\)$/.exec(c)![1]);
      expect(l).toBeLessThanOrEqual(60);
    }
  });

  it("stays neutral for a greyscale poster", () => {
    const p = buildPalette(
      pixels([
        [120, 120, 120, 500],
        [60, 60, 60, 500],
      ])
    );
    for (const c of p) expect(/(\d+)%\s+(\d+)%/.exec(c)![1]).toBe("6");
  });

  it("skips transparent pixels", () => {
    const data = [255, 0, 0, 0, 255, 0, 0, 0]; // fully transparent red
    const p = buildPalette(data);
    expect(p.every((c) => /hsl\(240 6%/.test(c))).toBe(true);
  });
});

describe("fallbackPalette", () => {
  it("is stable per seed and differs across seeds", () => {
    expect(fallbackPalette("a")).toEqual(fallbackPalette("a"));
    expect(fallbackPalette("a")).not.toEqual(fallbackPalette("b"));
    expect(fallbackPalette("a")).toHaveLength(5);
  });
});
