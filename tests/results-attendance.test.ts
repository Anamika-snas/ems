/**
 * tests/results-attendance.test.ts
 *
 * The attendance "paste a list" parser.
 */

import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/logger", () => ({
  default: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

import { parseAttendeeLines } from "@/components/organizer/ResultsSection";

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
