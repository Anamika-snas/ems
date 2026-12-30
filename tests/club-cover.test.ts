import { describe, expect, it } from "vitest";
import { clubGradient, clubHue } from "@/lib/clubs/cover";
import { ACCENTS } from "@/lib/clubs/page-settings";

describe("clubGradient", () => {
  it("is always the same for a club, and differs between clubs", () => {
    expect(clubGradient(" Code Club ")).toBe(clubGradient("code club"));
    expect(clubGradient("Code Club")).not.toBe(clubGradient("APEX Club"));
    expect(clubHue("")).toBe(0);
  });
  it("uses the accent the club chose, not the default one", () => {
    expect(clubGradient("Code Club", ACCENTS[1].hex)).toContain(ACCENTS[1].hex);
    expect(clubGradient("Code Club", ACCENTS[0].hex)).toBe(
      clubGradient("Code Club")
    );
  });
});
