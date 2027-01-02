import { describe, expect, it } from "vitest";
import { axisTop } from "@/components/club/overview/RegistrationsChart";
import {
  buildOverview,
  trendOf,
  type EventRow,
  type RegistrationRow,
} from "@/lib/clubs/overview";

const NOW = Date.parse("2026-12-30T06:00:00Z");
const event = (id: string, over: Partial<EventRow> = {}): EventRow => ({
  id,
  name: id,
  status: "approved",
  publish_at: null,
  start_datetime: "2027-01-10T04:00:00Z",
  end_datetime: "2027-01-10T10:00:00Z",
  updated_at: null,
  venue: null,
  estimated_participants: null,
  ...over,
});
const reg = (
  event_id: string,
  over: Partial<RegistrationRow> = {}
): RegistrationRow => ({
  event_id,
  registration_date: "2026-12-30T05:00:00Z",
  registration_status: "approved",
  pass_type: "standard",
  ...over,
});

describe("buildOverview", () => {
  it("handles a club with nothing yet", () => {
    const o = buildOverview([], [], [], NOW);
    expect(o.events.total).toBe(0);
    expect(o.next).toBeNull();
    expect(o.top).toEqual([]);
    expect(o.trend).toHaveLength(30);
    expect(o.trend[29]).toEqual({ day: "2026-12-30", count: 0 });
  });

  it("puts every event in exactly one stage", () => {
    const { total, ...stages } = buildOverview(
      [
        event("draft", { status: "draft" }),
        event("pending", { status: "pending_approval" }),
        event("review", { status: "under_review" }),
        event("rejected", { status: "rejected" }),
        event("scheduled", { publish_at: "2027-01-01T00:00:00Z" }),
        event("upcoming"),
        event("undated", { start_datetime: null, end_datetime: null }),
        event("running", { start_datetime: "2026-12-30T01:00:00Z" }),
        event("done", {
          start_datetime: "2026-12-01T01:00:00Z",
          end_datetime: "2026-12-01T05:00:00Z",
        }),
      ],
      [],
      [],
      NOW
    ).events;
    expect(stages).toEqual({
      drafts: 1,
      pending: 2,
      rejected: 1,
      scheduled: 1,
      upcoming: 2,
      ongoing: 1,
      completed: 1,
    });
    expect(Object.values(stages).reduce((a, b) => a + b)).toBe(total);
  });

  it("picks the soonest live event and counts only held seats", () => {
    const o = buildOverview(
      [
        event("later"),
        event("soon", { start_datetime: "2027-01-02T04:00:00Z" }),
        event("draft", {
          status: "draft",
          start_datetime: "2026-12-31T04:00:00Z",
        }),
      ],
      [
        reg("soon"),
        reg("soon", { registration_status: "pending" }),
        reg("soon", { registration_status: "rejected" }),
        reg("soon", { pass_type: "waitlist" }),
      ],
      [
        { event_id: "soon", available_quantity: 30 },
        { event_id: "soon", available_quantity: 20 },
      ],
      NOW
    );
    expect(o.next).toMatchObject({ id: "soon", held: 2, capacity: 50 });
    expect(o.registrations).toEqual({ total: 4, confirmed: 1, waitlist: 1 });
  });

  it("groups registrations by day in India", () => {
    const o = buildOverview(
      [event("a")],
      // 19:00 UTC on the 28th is already the 29th in India.
      [reg("a", { registration_date: "2026-12-28T19:00:00Z" })],
      [],
      NOW
    );
    expect(o.trend.find((d) => d.count)?.day).toBe("2026-12-29");
  });
});

it("rounds the chart axis to a value that halves cleanly", () => {
  for (const n of [0, 1, 3, 7, 11, 45, 99, 101, 950]) {
    expect(axisTop(n)).toBeGreaterThanOrEqual(n);
    expect(axisTop(n) % 2).toBe(0);
  }
});

describe("trendOf", () => {
  it("counts Indian days and keeps empty ones", () => {
    // 18:29 UTC is 23:59 in India; 18:30 UTC is already the next day.
    const t = trendOf(
      ["2026-12-29T18:29:00Z", "2026-12-29T18:30:00Z", null, "2026-01-01"],
      NOW
    );
    expect(t).toHaveLength(30);
    expect(t.slice(-3).map((d) => d.count)).toEqual([0, 1, 1]);
  });
});
