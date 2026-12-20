import { describe, expect, it } from "vitest";
import {
  MAX_POSTER_BYTES,
  POSTER_SLOTS,
  cardBanner,
  distinctSquare,
  posterExt,
  posterProblem,
  sizeText,
} from "@/lib/events/posters";

const [card, banner, square] = POSTER_SLOTS;
const png = { type: "image/png", size: 200_000 };

describe("poster slots", () => {
  it("defines three slots whose recommended size matches their ratio", () => {
    expect(POSTER_SLOTS.map((s) => s.shape)).toEqual(["16:9", "21:9", "1x1"]);
    for (const s of POSTER_SLOTS) {
      expect(Math.abs(s.width / s.height / s.ratio - 1)).toBeLessThan(0.001);
      expect(s.minWidth).toBeLessThanOrEqual(s.width);
    }
    expect(sizeText(card)).toBe("1280 × 720 px");
  });

  it("accepts the recommended size for every slot", () => {
    for (const s of POSTER_SLOTS) {
      expect(
        posterProblem(s, png, { width: s.width, height: s.height })
      ).toBeNull();
    }
  });

  it("accepts larger images of the right shape and small shape drift", () => {
    expect(posterProblem(card, png, { width: 2560, height: 1440 })).toBeNull();
    expect(posterProblem(card, png, { width: 1280, height: 730 })).toBeNull();
  });

  it("rejects the wrong shape and says what is needed", () => {
    const msg = posterProblem(card, png, { width: 1080, height: 1350 });
    expect(msg).toContain("1080 × 1350");
    expect(msg).toContain("16:9");
    expect(msg).toContain("1280 × 720");
    expect(posterProblem(square, png, { width: 1280, height: 720 })).toContain(
      "1:1"
    );
    expect(posterProblem(banner, png, { width: 1280, height: 720 })).toContain(
      "21:9"
    );
  });

  it("rejects images that are too small", () => {
    expect(posterProblem(card, png, { width: 640, height: 360 })).toContain(
      "at least 960"
    );
    expect(posterProblem(square, png, { width: 400, height: 400 })).toContain(
      "at least 600"
    );
  });

  it("rejects bad types, big files and unreadable images", () => {
    const ok = { width: 1280, height: 720 };
    expect(
      posterProblem(card, { type: "image/svg+xml", size: 10 }, ok)
    ).toMatch(/JPG, PNG or WebP/);
    expect(posterProblem(card, { type: "image/gif", size: 10 }, ok)).toMatch(
      /JPG, PNG or WebP/
    );
    expect(
      posterProblem(
        card,
        { type: "image/jpeg", size: MAX_POSTER_BYTES + 1 },
        ok
      )
    ).toMatch(/over 5 MB/);
    expect(posterProblem(card, png, null)).toMatch(/Couldn't read/);
    expect(posterProblem(card, png, { width: 0, height: 0 })).toMatch(
      /Couldn't read/
    );
  });

  it("maps accepted types to file extensions", () => {
    expect(posterExt("image/jpeg")).toBe("jpg");
    expect(posterExt("image/png")).toBe("png");
    expect(posterExt("image/webp")).toBe("webp");
  });
});

describe("choosing posters", () => {
  it("cardBanner prefers 16:9, then 21:9, then 1:1", () => {
    expect(cardBanner(null)).toBeNull();
    expect(cardBanner({ "1x1": "s", "21:9": "w", "16:9": "c" })).toBe("c");
    expect(cardBanner({ "1x1": "s", "21:9": "w" })).toBe("w");
    expect(cardBanner({ "1x1": "s" })).toBe("s");
  });

  it("distinctSquare ignores the legacy copy of the card poster", () => {
    expect(distinctSquare(null)).toBeNull();
    expect(distinctSquare({ "16:9": "a", "1x1": "a" })).toBeNull();
    expect(distinctSquare({ "21:9": "a", "1x1": "a" })).toBeNull();
    expect(distinctSquare({ "16:9": "a", "1x1": "b" })).toBe("b");
    expect(distinctSquare({ "1x1": "b" })).toBe("b");
    expect(distinctSquare({ "16:9": "a" })).toBeNull();
  });
});
