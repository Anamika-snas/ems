import { describe, expect, it } from "vitest";
import { festivalOn, moodOf, WEATHERS } from "@/components/student/season/mood";

const at = (when: string) => new Date(`${when}+05:30`);
const bright = ([r, g, b]: number[]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

describe("the mood of the lake", () => {
  it("knows the festivals by the calendar in India", () => {
    expect(festivalOn(at("2027-10-29T20:00"))).toBe("diwali");
    expect(festivalOn(at("2027-10-31T00:30"))).toBe(null);
    expect(festivalOn(at("2027-03-22T09:00"))).toBe("holi");
    expect(festivalOn(at("2027-12-25T09:00"))).toBe("christmas");
    expect(festivalOn(at("2027-12-31T23:59"))).toBe("newyear");
    expect(festivalOn(at("2028-01-01T00:10"))).toBe("newyear");
    expect(festivalOn(at("2028-01-02T00:10"))).toBe(null);
    expect(festivalOn(at("2027-08-15T00:10"))).toBe("tricolour");
    expect(festivalOn(at("2027-01-26T12:00"))).toBe("tricolour");
  });

  it("lights the lamps only at night, and floats none on ice", () => {
    const date = at("2027-10-29T20:00");
    expect(moodOf("autumn-dark", date).lamps).toHaveLength(3);
    expect(moodOf("autumn-dark", date).diyas).toBeGreaterThan(0);
    expect(moodOf("autumn-light", date).lamps).toBe(null);
    expect(moodOf("winter-dark", date).diyas).toBe(0);
  });

  it("keeps the day as bright as the painting, and never brightens the night", () => {
    for (let hour = 0; hour < 24; hour++) {
      const date = at(`2027-04-05T${String(hour).padStart(2, "0")}:00`);
      expect(bright(moodOf("spring-light", date).light)).toBeCloseTo(1);
      for (const part of moodOf("spring-dark", date).light)
        expect(part).toBeLessThanOrEqual(1);
    }
    expect(moodOf("spring-light", at("2027-04-05T12:00")).light).toEqual(
      [1, 1, 1].map((v) => expect.closeTo(v))
    );
  });

  it("has one weather a day, and no rain on a frozen lake", () => {
    const seen = new Set<string>();
    for (let day = 1; day <= 28; day++) {
      const date = `2027-07-${String(day).padStart(2, "0")}`;
      const morning = moodOf("summer-light", at(`${date}T00:10`)).weather;
      expect(moodOf("summer-dark", at(`${date}T23:50`)).weather).toBe(morning);
      seen.add(morning);
      expect(moodOf("winter-light", at(`${date}T12:00`)).weather).not.toBe(
        "rain"
      );
    }
    expect([...seen].sort()).toEqual([...WEATHERS].sort());
  });
});
