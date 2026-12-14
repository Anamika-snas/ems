/**
 * tests/sky-themes.test.ts
 *
 * The club's colour themes for an event page (lib/events/sky-themes.ts).
 */

import { afterEach, describe, expect, it } from "vitest";
import {
  CUSTOM_COLORS_KEY,
  CUSTOM_KEY,
  DEFAULT_CUSTOM_COLORS,
  SKY_KEY,
  SKY_THEMES,
  closestTheme,
  customColorsOf,
  customTheme,
  parseHex,
  resolveSky,
  skyCardStyle,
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

describe("parseHex", () => {
  it("reads a six-digit colour, in lower case", () => {
    expect(parseHex("#8b5cf6")).toBe("#8b5cf6");
    expect(parseHex("#8B5CF6")).toBe("#8b5cf6");
  });

  it("rejects everything else", () => {
    for (const bad of [
      "#fff",
      "#8b5cf",
      "#8b5cf66",
      "8b5cf6",
      "#8b5cfg",
      "#8b5cf6;color:red",
      "#8b5cf6\n",
      " #8b5cf6",
      "javascript:alert(1)",
      "url(x)",
      "",
    ]) {
      expect(parseHex(bad)).toBeNull();
    }
    for (const notText of [null, undefined, 3, {}, ["#8b5cf6"]]) {
      expect(parseHex(notText)).toBeNull();
    }
  });
});

describe("custom colours", () => {
  const mine = ["#ff0000", "#00ff00", "#0000ff"];

  it("make a five-colour theme the sky can read", () => {
    const t = customTheme(mine);
    expect(t.key).toBe(CUSTOM_KEY);
    expect(t.palette).toHaveLength(5);
    for (const colour of t.palette) {
      expect(colour).toMatch(/^hsl\(\d+ \d+% \d+%\)$/);
      expect(hslToRgb(colour)).not.toEqual([128, 128, 128]);
    }
    for (const mode of ["dark", "light"] as const) {
      for (const lab of toneColors(t.palette, mode)) {
        expect(lab.every(Number.isFinite)).toBe(true);
      }
    }
  });

  it("puts the club's colours first, as the big clouds", () => {
    const [red, green, blue] = customTheme(mine).palette;
    expect(red).toBe("hsl(0 100% 50%)");
    expect(green).toBe("hsl(120 100% 50%)");
    expect(blue).toBe("hsl(240 100% 50%)");
  });

  it("falls back to the starting colour for anything unreadable", () => {
    const t = customTheme(["nope", "#ff0000"]);
    const start = customTheme(DEFAULT_CUSTOM_COLORS);
    expect(t.palette[0]).toBe(start.palette[0]);
    expect(t.palette[1]).toBe("hsl(0 100% 50%)");
    expect(t.palette[2]).toBe(start.palette[2]);
    expect(customTheme([]).palette).toEqual(start.palette);
  });

  it("keeps a grey a grey instead of inventing a hue", () => {
    const [grey] = customTheme(["#808080", "#808080", "#808080"]).palette;
    expect(grey).toBe("hsl(0 0% 50%)");
  });

  it("is what resolveSky gives for 'custom'", () => {
    expect(resolveSky(CUSTOM_KEY, mine)).toEqual(customTheme(mine));
    expect(resolveSky("ocean")?.key).toBe("ocean");
    expect(resolveSky(null)).toBeNull();
    expect(resolveSky("nope")).toBeNull();
  });

  it("are found in theme_colors", () => {
    const stored = {
      [SKY_KEY]: CUSTOM_KEY,
      [CUSTOM_COLORS_KEY]: mine.join(","),
    };
    expect(skyThemeOf(stored)).toEqual(customTheme(mine));
    expect(customColorsOf(stored)).toEqual(mine);
  });

  it("are ignored unless all three read (the poster's colours show instead)", () => {
    for (const colours of [
      undefined,
      "",
      "#ff0000",
      "#ff0000,#00ff00",
      "#ff0000,#00ff00,#0000ff,#ffffff",
      "#ff0000,#00ff00,blue",
      "#ff0000,#00ff00,#0000ff;color:red",
      3,
      { 0: "#ff0000", 1: "#00ff00", 2: "#0000ff" },
    ]) {
      expect(
        skyThemeOf({ [SKY_KEY]: CUSTOM_KEY, [CUSTOM_COLORS_KEY]: colours })
      ).toBeNull();
    }
  });

  it("start from the picker's colours when the club has none", () => {
    expect(customColorsOf(null)).toEqual([...DEFAULT_CUSTOM_COLORS]);
    expect(customColorsOf({ [SKY_KEY]: "ocean" })).toEqual([
      ...DEFAULT_CUSTOM_COLORS,
    ]);
    expect(customColorsOf({ [CUSTOM_COLORS_KEY]: "junk" })).toEqual([
      ...DEFAULT_CUSTOM_COLORS,
    ]);
  });
});

describe("withSkyTheme and custom colours", () => {
  const mine = ["#FF0000", "#00ff00", "#0000FF"];

  it("stores the pick and the colours (lower case), keeping other keys", () => {
    expect(withSkyTheme({ primary: "#fff" }, CUSTOM_KEY, mine)).toEqual({
      primary: "#fff",
      [SKY_KEY]: CUSTOM_KEY,
      [CUSTOM_COLORS_KEY]: "#ff0000,#00ff00,#0000ff",
    });
  });

  it("uses the starting colours when none are given", () => {
    expect(withSkyTheme(null, CUSTOM_KEY)).toEqual({
      [SKY_KEY]: CUSTOM_KEY,
      [CUSTOM_COLORS_KEY]: DEFAULT_CUSTOM_COLORS.join(","),
    });
  });

  it("drops the colours when the club moves to a built-in theme or none", () => {
    const custom = withSkyTheme({ primary: "#fff" }, CUSTOM_KEY, mine);
    expect(withSkyTheme(custom, "gold")).toEqual({
      primary: "#fff",
      [SKY_KEY]: "gold",
    });
    expect(withSkyTheme(custom, null)).toEqual({ primary: "#fff" });
    expect(withSkyTheme(withSkyTheme(null, CUSTOM_KEY, mine), null)).toBeNull();
  });

  it("replaces earlier custom colours", () => {
    const first = withSkyTheme(null, CUSTOM_KEY, mine);
    const next = withSkyTheme(first, CUSTOM_KEY, [
      "#111111",
      "#222222",
      "#333333",
    ]);
    expect(next?.[CUSTOM_COLORS_KEY]).toBe("#111111,#222222,#333333");
  });

  it("clears the pick when the colours cannot be read, rather than storing junk", () => {
    expect(withSkyTheme({ primary: "#fff" }, CUSTOM_KEY, ["#fff"])).toEqual({
      primary: "#fff",
    });
    expect(
      withSkyTheme(null, CUSTOM_KEY, ["red", "#00ff00", "#0000ff"])
    ).toBeNull();
    expect(
      withSkyTheme(null, CUSTOM_KEY, ["#ff0000", "#00ff00", "x;y:z"])
    ).toBeNull();
  });

  it("never carries stray colours along with a built-in pick", () => {
    expect(
      withSkyTheme({ [CUSTOM_COLORS_KEY]: "#ff0000,#00ff00,#0000ff" }, "rose")
    ).toEqual({ [SKY_KEY]: "rose" });
  });

  it("round-trips through skyThemeOf", () => {
    const stored = withSkyTheme(null, CUSTOM_KEY, mine);
    expect(skyThemeOf(stored)).toEqual(customTheme(mine));
  });
});

describe("closestTheme (match my poster)", () => {
  const palette = (...hues: number[]) =>
    hues.map((h, i) => `hsl(${h} ${70 - i * 4}% ${50 - i * 2}%)`);

  it("finds each built-in theme from its own colours", () => {
    for (const t of SKY_THEMES) {
      expect(closestTheme(t.palette)?.key).toBe(t.key);
    }
  });

  it("picks a warm theme for a red poster", () => {
    const key = closestTheme(palette(2, 14, 350, 24, 8))?.key;
    expect(["ember", "sunset", "rose"]).toContain(key);
  });

  it("picks a cool theme for a blue poster", () => {
    const key = closestTheme(palette(210, 200, 222, 190, 214))?.key;
    expect(["ocean", "royal"]).toContain(key);
  });

  it("picks the green theme for a green poster", () => {
    expect(closestTheme(palette(150, 140, 165, 120, 158))?.key).toBe("forest");
  });

  it("has nothing to match for a black-and-white poster", () => {
    const grey = ["hsl(240 6% 30%)", "hsl(240 6% 35%)", "hsl(240 6% 40%)"];
    expect(closestTheme(grey)).toBeNull();
    expect(closestTheme([])).toBeNull();
  });
});

describe("skyCardStyle", () => {
  it("is nothing for an event with no club pick", () => {
    expect(skyCardStyle(null)).toBeUndefined();
    expect(skyCardStyle({})).toBeUndefined();
    expect(skyCardStyle({ primary: "#7c3aed" })).toBeUndefined();
    expect(skyCardStyle({ [SKY_KEY]: "nope" })).toBeUndefined();
  });

  it("hands a card the theme's first three colours", () => {
    const ocean = SKY_THEMES.find((t) => t.key === "ocean")!;
    expect(skyCardStyle({ [SKY_KEY]: "ocean" })).toEqual({
      "--card-sky-1": ocean.palette[0],
      "--card-sky-2": ocean.palette[1],
      "--card-sky-3": ocean.palette[2],
    });
  });

  it("only ever carries plain hsl() colours, even from a custom pick", () => {
    const style = skyCardStyle({
      [SKY_KEY]: CUSTOM_KEY,
      [CUSTOM_COLORS_KEY]: "#ff0000,#00ff00,#0000ff",
    });
    expect(style).toBeDefined();
    for (const value of Object.values(style!)) {
      expect(value).toMatch(/^hsl\(\d+ \d+% \d+%\)$/);
    }
    // A tampered pick is not worn at all.
    expect(
      skyCardStyle({
        [SKY_KEY]: CUSTOM_KEY,
        [CUSTOM_COLORS_KEY]: "#ff0000,#00ff00,red;background:url(x)",
      })
    ).toBeUndefined();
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
