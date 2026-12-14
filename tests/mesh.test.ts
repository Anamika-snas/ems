/**
 * tests/mesh.test.ts
 *
 * OKLab 5-point mesh used by the event page backdrop.
 */

import { describe, it, expect } from "vitest";
import {
  hslToRgb,
  labToHex,
  oklabToSrgb,
  renderMesh,
  srgbToOklab,
  toneColors,
} from "@/lib/utils/mesh";

const PAL = [
  "hsl(45 70% 55%)",
  "hsl(170 40% 40%)",
  "hsl(5 75% 48%)",
  "hsl(350 70% 35%)",
  "hsl(200 60% 45%)",
];

describe("colour maths", () => {
  it("round-trips sRGB through OKLab", () => {
    for (const [r, g, b] of [
      [255, 0, 0],
      [20, 140, 200],
      [128, 128, 128],
      [250, 240, 10],
    ] as const) {
      const out = oklabToSrgb(...srgbToOklab(r, g, b));
      expect(Math.abs(out[0] - r)).toBeLessThanOrEqual(1);
      expect(Math.abs(out[1] - g)).toBeLessThanOrEqual(1);
      expect(Math.abs(out[2] - b)).toBeLessThanOrEqual(1);
    }
  });

  it("parses the hsl() strings buildPalette emits", () => {
    const [r, g, b] = hslToRgb("hsl(0 100% 50%)");
    expect([Math.round(r), Math.round(g), Math.round(b)]).toEqual([255, 0, 0]);
  });
});

describe("labToHex", () => {
  it("formats a colour as #rrggbb", () => {
    expect(labToHex(srgbToOklab(255, 0, 0))).toBe("#ff0000");
    expect(labToHex(srgbToOklab(0, 128, 255))).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe("toneColors", () => {
  it("keeps dark mode deep and light mode luminous", () => {
    for (const [L] of toneColors(PAL, "dark")) {
      expect(L).toBeGreaterThanOrEqual(0.42);
      expect(L).toBeLessThanOrEqual(0.64);
    }
    for (const [L] of toneColors(PAL, "light")) {
      expect(L).toBeGreaterThanOrEqual(0.72);
      expect(L).toBeLessThanOrEqual(0.88);
    }
  });

  it("keeps every colour inside sRGB", () => {
    for (const mode of ["dark", "light"] as const)
      for (const lab of toneColors(PAL, mode)) {
        const [r, g, b] = oklabToSrgb(...lab);
        for (const c of [r, g, b]) {
          expect(c).toBeGreaterThanOrEqual(0);
          expect(c).toBeLessThanOrEqual(255);
        }
      }
  });

  it("leaves a grey poster grey", () => {
    const grey = Array(5).fill("hsl(240 6% 40%)");
    for (const [, a, b] of toneColors(grey, "dark"))
      expect(Math.hypot(a, b)).toBeLessThan(0.03);
  });
});

describe("renderMesh", () => {
  const draw = (t: number) => {
    const out = new Uint8ClampedArray(64 * 40 * 4);
    renderMesh(out, 64, 40, toneColors(PAL, "dark"), t);
    return out;
  };

  it("fills every pixel, opaque", () => {
    const out = draw(0);
    for (let i = 3; i < out.length; i += 4) expect(out[i]).toBe(255);
  });

  it("is deterministic without dither, and moves over time", () => {
    expect(Array.from(draw(3))).toEqual(Array.from(draw(3)));
    expect(Array.from(draw(3))).not.toEqual(Array.from(draw(25)));
  });

  it("has no hard seams: neighbours stay close", () => {
    const out = draw(0);
    let worst = 0;
    for (let y = 0; y < 40; y++)
      for (let x = 0; x < 63; x++)
        for (let c = 0; c < 3; c++)
          worst = Math.max(
            worst,
            Math.abs(out[(y * 64 + x) * 4 + c] - out[(y * 64 + x + 1) * 4 + c])
          );
    expect(worst).toBeLessThan(14);
  });
});
