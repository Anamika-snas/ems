import { describe, it, expect } from "vitest";
import { monthInIndia, seasonOf, seasonOfMonth } from "@/lib/student/season";

describe("seasonOfMonth", () => {
  it.each([
    [1, "winter"],
    [2, "winter"],
    [3, "spring"],
    [4, "spring"],
    [5, "spring"],
    [6, "summer"],
    [7, "summer"],
    [8, "summer"],
    [9, "autumn"],
    [10, "autumn"],
    [11, "autumn"],
    [12, "winter"],
  ] as const)("month %i is %s", (month, season) => {
    expect(seasonOfMonth(month)).toBe(season);
  });
});

describe("seasonOf (Asia/Kolkata)", () => {
  it("uses the Indian calendar, not UTC, at a month boundary", () => {
    // 2026-02-28 20:00 UTC is already 2026-03-01 01:30 in India.
    expect(seasonOf(new Date("2026-02-28T20:00:00Z"))).toBe("spring");
    // 2026-05-31 19:00 UTC is 2026-06-01 00:30 in India.
    expect(seasonOf(new Date("2026-05-31T19:00:00Z"))).toBe("summer");
    // Still May in India at 18:00 UTC.
    expect(seasonOf(new Date("2026-05-31T18:00:00Z"))).toBe("spring");
  });

  it("handles the new-year boundary", () => {
    // 2026-12-31 19:00 UTC is 2027-01-01 00:30 in India: winter both sides.
    expect(monthInIndia(new Date("2026-12-31T19:00:00Z"))).toBe(1);
    expect(seasonOf(new Date("2026-12-31T19:00:00Z"))).toBe("winter");
    expect(seasonOf(new Date("2027-01-15T12:00:00Z"))).toBe("winter");
    expect(seasonOf(new Date("2026-12-01T05:00:00Z"))).toBe("winter");
  });

  it("returns every season across a year", () => {
    const seen = new Set(
      Array.from({ length: 12 }, (_, i) =>
        seasonOf(new Date(Date.UTC(2026, i, 15, 6)))
      )
    );
    expect([...seen].sort()).toEqual(["autumn", "spring", "summer", "winter"]);
  });
});
