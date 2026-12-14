import { describe, expect, it } from "vitest";
import {
  breakdown,
  growth,
  liveStats,
  participants,
  statusOf,
} from "@/lib/events/live-stats";

const reg = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  name: `P${id}`,
  email: `${id}@example.com`,
  pass_type: "general",
  registration_status: "approved",
  registration_date: "2026-03-01T05:00:00Z",
  branch: "CSE",
  year_of_study: 2,
  ...over,
});

describe("live stats", () => {
  const regs = [
    reg("a"),
    reg("b", { registration_date: "2026-03-02T05:00:00Z" }),
    reg("c", { registration_status: "pending", branch: "ECE" }),
    reg("d", { pass_type: "waitlist", registration_status: "pending" }),
    reg("e", { registration_status: "rejected" }),
  ];
  const att = [
    {
      id: "x1",
      participant_id: "a",
      name: "Pa",
      roll_no: null,
      email: "a@example.com",
      created_at: "2026-03-10T05:00:00Z",
      method: "qr",
    },
    {
      id: "x2",
      participant_id: null,
      name: "Walk",
      roll_no: null,
      email: "walk@example.com",
      created_at: "2026-03-10T05:05:00Z",
    },
  ];
  const people = participants(regs, att);

  it("classifies registrations", () => {
    expect(
      statusOf({ pass_type: "waitlist", registration_status: "approved" })
    ).toBe("waitlist");
    expect(people.map((p) => p.status)).toEqual([
      "confirmed",
      "confirmed",
      "pending",
      "waitlist",
      "rejected",
    ]);
  });

  it("counts only real rows", () => {
    const s = liveStats(people, att.length, 10);
    expect(s).toMatchObject({
      total: 5,
      confirmed: 2,
      pending: 1,
      waitlist: 1,
      rejected: 1,
      checkedIn: 2,
      confirmedCheckedIn: 1,
      walkIns: 1,
      capacity: 10,
      seatsLeft: 6, // waitlist doesn't hold a seat
      attendanceRate: 50,
      fillRate: 40,
    });
  });

  it("handles no limit and no confirmed", () => {
    const s = liveStats([], 0, null);
    expect(s.seatsLeft).toBeNull();
    expect(s.attendanceRate).toBeNull();
    expect(s.fillRate).toBeNull();
  });

  it("builds cumulative growth by IST day", () => {
    expect(growth(people).map((g) => [g.date, g.count, g.total])).toEqual([
      ["2026-03-01", 4, 4],
      ["2026-03-02", 1, 5],
    ]);
  });

  it("breaks down registered vs attended, skipping rejected", () => {
    const d = breakdown(people, "department");
    expect(d).toEqual([
      { label: "CSE", registered: 3, attended: 1 },
      { label: "ECE", registered: 1, attended: 0 },
    ]);
  });
});
