/**
 * tests/sky-themes.test.ts
 *
 * The club's colour themes for an event page (lib/events/sky-themes.ts).
 */

import { afterEach, describe, expect, it } from "vitest";
import {
  SKY_KEY,
  SKY_THEMES,
  skySwatch,
  skyThemeOf,
  withSkyTheme,
} from "@/lib/events/sky-themes";
import { hslToRgb, toneColors } from "@/lib/utils/mesh";
import {
  closeAmbience,
  getAmbience,
  openAmbience,
} from "@/components/student/event-ambience";

describe("theme list", () => {
  it("has unique keys and five colours each", () => {
    const keys = SKY_THEMES.map((t) => t.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const t of SKY_THEMES) {
      expect(t.label.length).toBeGreaterThan(0);
      expect(t.palette).toHaveLength(5);
    }
  });

  it("only uses colours the sky can read (hsl)", () => {
    for (const t of SKY_THEMES) {
      for (const colour of t.palette) {
        // hslToRgb falls back to mid grey when it cannot parse a colour.
        expect(hslToRgb(colour)).not.toEqual([128, 128, 128]);
      }
      // …and they tone for both themes without producing NaN.
      for (const mode of ["dark", "light"] as const) {
        for (const lab of toneColors(t.palette, mode)) {
          expect(lab.every(Number.isFinite)).toBe(true);
        }
      }
    }
  });

  it("builds a swatch gradient from the first three colours", () => {
    const t = SKY_THEMES[0];
    const css = skySwatch(t);
    expect(css).toContain("linear-gradient");
    expect(css).toContain(t.palette[0]);
    expect(css).toContain(t.palette[2]);
  });
});

describe("skyThemeOf", () => {
  it("finds the pick in theme_colors", () => {
    expect(skyThemeOf({ [SKY_KEY]: "ocean" })?.key).toBe("ocean");
  });

  it("is null for no pick, an unknown pick, or junk", () => {
    expect(skyThemeOf(null)).toBeNull();
    expect(skyThemeOf(undefined)).toBeNull();
    expect(skyThemeOf("ocean")).toBeNull();
    expect(skyThemeOf({})).toBeNull();
    expect(skyThemeOf({ [SKY_KEY]: "nope" })).toBeNull();
    expect(skyThemeOf({ [SKY_KEY]: 3 })).toBeNull();
  });
});

describe("withSkyTheme", () => {
  it("sets the pick and keeps other theme colours", () => {
    expect(withSkyTheme({ primary: "#fff" }, "rose")).toEqual({
      primary: "#fff",
      [SKY_KEY]: "rose",
    });
  });

  it("replaces an earlier pick", () => {
    expect(withSkyTheme({ [SKY_KEY]: "rose" }, "gold")).toEqual({
      [SKY_KEY]: "gold",
    });
  });

  it("clears the pick, keeping other keys", () => {
    expect(withSkyTheme({ primary: "#fff", [SKY_KEY]: "rose" }, null)).toEqual({
      primary: "#fff",
    });
  });

  it("returns null when nothing is left, so a never-themed event stays untouched", () => {
    expect(withSkyTheme(null, null)).toBeNull();
    expect(withSkyTheme({ [SKY_KEY]: "rose" }, null)).toBeNull();
  });

  it("ignores a key that is not a theme", () => {
    expect(withSkyTheme(null, "nope")).toBeNull();
  });

  it("drops non-string values instead of writing them back", () => {
    expect(withSkyTheme({ a: "x", b: 3, c: null } as unknown, "ocean")).toEqual(
      { a: "x", [SKY_KEY]: "ocean" }
    );
  });
});

describe("the sky's themed flag", () => {
  afterEach(() => closeAmbience());

  it("re-opens when a club's pick replaces the poster's colours", () => {
    const palette = SKY_THEMES[0].palette;
    openAmbience("e1", palette);
    expect(getAmbience()?.themed).toBe(false);
    openAmbience("e1", palette, true);
    expect(getAmbience()?.themed).toBe(true);
  });
});
