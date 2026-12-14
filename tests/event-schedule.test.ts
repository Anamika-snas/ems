import { describe, expect, it } from "vitest";
import {
  fromIst,
  groupByDay,
  istDate,
  istTime,
  scheduleIssues,
  sessionState,
  speakerNames,
} from "@/lib/events/schedule";

const event = {
  start_datetime: fromIst("2026-03-10", "09:00"),
  end_datetime: fromIst("2026-03-11", "18:00"),
};
let n = 0;
const s = (
  date: string,
  a: string,
  b: string,
  extra: Partial<{ venue: string; speaker: string; title: string }> = {}
) => ({
  id: `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`,
  title: extra.title ?? `S${n}`,
  starts_at: fromIst(date, a),
  ends_at: fromIst(date, b),
  venue: extra.venue ?? "",
  speaker: extra.speaker ?? "",
  position: n,
});

describe("IST helpers", () => {
  it("round-trips college time", () => {
    const iso = fromIst("2026-03-10", "23:30");
    expect(iso).toBe("2026-03-10T18:00:00.000Z");
    expect(istDate(iso)).toBe("2026-03-10");
    expect(istTime(iso)).toBe("23:30");
  });
});

describe("scheduleIssues", () => {
  it("accepts a clean multi-day schedule", () => {
    const list = [
      s("2026-03-10", "08:30", "09:30", { venue: "Hall A" }), // before listed start, same day: ok
      s("2026-03-10", "09:30", "11:00", { venue: "Hall A" }), // touches, no overlap
      s("2026-03-11", "10:00", "12:00", { venue: "Hall A" }),
    ];
    expect(scheduleIssues(list, event)).toEqual([]);
  });

  it("rejects end before start", () => {
    const issues = scheduleIssues([s("2026-03-10", "11:00", "10:00")], event);
    expect(issues).toHaveLength(1);
    expect(issues[0].level).toBe("error");
  });

  it("rejects sessions outside the event dates", () => {
    const issues = scheduleIssues(
      [s("2026-03-09", "10:00", "11:00"), s("2026-03-12", "10:00", "11:00")],
      event
    );
    expect(issues.filter((i) => i.level === "error")).toHaveLength(2);
  });

  it("blocks two sessions in one venue at once (case and spaces ignored)", () => {
    const issues = scheduleIssues(
      [
        s("2026-03-10", "10:00", "11:00", { venue: "Seminar Hall" }),
        s("2026-03-10", "10:30", "11:30", { venue: "  seminar   hall " }),
      ],
      event
    );
    expect(issues).toHaveLength(1);
    expect(issues[0].level).toBe("error");
  });

  it("warns (not blocks) on a speaker in two places", () => {
    const issues = scheduleIssues(
      [
        s("2026-03-10", "10:00", "11:00", {
          venue: "A",
          speaker: "Dr. Rao, Ms. Iyer",
        }),
        s("2026-03-10", "10:30", "11:30", { venue: "B", speaker: "ms. iyer" }),
      ],
      event
    );
    expect(issues).toHaveLength(1);
    expect(issues[0].level).toBe("warning");
  });

  it("splits speaker lists", () => {
    expect(speakerNames("Dr. A, Prof. B & C and D / E")).toEqual([
      "dr. a",
      "prof. b",
      "c",
      "d",
      "e",
    ]);
  });
});

describe("groupByDay / sessionState", () => {
  it("groups by IST day in time order", () => {
    const days = groupByDay([
      { ...s("2026-03-11", "10:00", "11:00") },
      { ...s("2026-03-10", "14:00", "15:00") },
      { ...s("2026-03-10", "09:00", "10:00") },
    ]);
    expect(days.map((d) => d.date)).toEqual(["2026-03-10", "2026-03-11"]);
    expect(days[0].sessions.map((x) => istTime(x.starts_at))).toEqual([
      "09:00",
      "14:00",
    ]);
  });

  it("knows live, done and upcoming", () => {
    const x = s("2026-03-10", "10:00", "11:00");
    expect(sessionState(x, Date.parse(fromIst("2026-03-10", "09:59")))).toBe(
      "upcoming"
    );
    expect(sessionState(x, Date.parse(fromIst("2026-03-10", "10:30")))).toBe(
      "live"
    );
    expect(sessionState(x, Date.parse(fromIst("2026-03-10", "11:00")))).toBe(
      "done"
    );
  });
});
