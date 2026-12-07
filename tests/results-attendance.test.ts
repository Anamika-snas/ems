/**
 * tests/results-attendance.test.ts
 *
 * Winners / attendance input rules and the "paste a list" parser.
 */

import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/logger", () => ({
  default: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

import { putWinnersSchema, postAttendanceSchema } from "@/lib/api/schemas";
import { parseAttendeeLines } from "@/components/organizer/ResultsSection";

describe("putWinnersSchema", () => {
  it("uppercases roll numbers and blanks become null", () => {
    const r = putWinnersSchema.parse({
      winners: [
        {
          position: 1,
          name: " Asha ",
          roll_no: "24r21a0501",
          prize: "",
          team_name: "",
        },
      ],
    });
    expect(r.winners[0]).toMatchObject({
      name: "Asha",
      roll_no: "24R21A0501",
      prize: null,
      team_name: null,
    });
  });

  it("allows clearing all winners", () => {
    expect(putWinnersSchema.safeParse({ winners: [] }).success).toBe(true);
  });

  it("rejects a winner without a name or a bad place", () => {
    expect(
      putWinnersSchema.safeParse({ winners: [{ position: 1, name: " " }] })
        .success
    ).toBe(false);
    expect(
      putWinnersSchema.safeParse({ winners: [{ position: 0, name: "A" }] })
        .success
    ).toBe(false);
  });

  it("rejects extra fields like event_id", () => {
    expect(
      putWinnersSchema.safeParse({
        winners: [{ position: 1, name: "A", event_id: "x" }],
      }).success
    ).toBe(false);
  });
});

describe("postAttendanceSchema", () => {
  it("needs at least one person", () => {
    expect(postAttendanceSchema.safeParse({ attendees: [] }).success).toBe(
      false
    );
  });
  it("accepts a walk-in with just a name", () => {
    expect(
      postAttendanceSchema.safeParse({ attendees: [{ name: "Ravi" }] }).success
    ).toBe(true);
  });
});

describe("parseAttendeeLines", () => {
  it("reads Name, Roll lines and Excel tabs, either order", () => {
    expect(
      parseAttendeeLines(
        "Name, Roll no\nAsha Rao, 24r21a0501\n24R21A0502\tVikram S\nWalk In Person\n\n"
      )
    ).toEqual([
      { name: "Asha Rao", roll_no: "24R21A0501" },
      { name: "Vikram S", roll_no: "24R21A0502" },
      { name: "Walk In Person", roll_no: null },
    ]);
  });
});
