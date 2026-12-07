/**
 * tests/visibility.test.ts
 *
 * Scheduled go-live (events.publish_at): when an event shows publicly.
 */

import { describe, it, expect } from "vitest";
import { isLive, isScheduled, liveFilter } from "@/lib/events/visibility";
import { adminCreateEventSchema } from "@/lib/api/schemas";

const now = new Date("2026-12-07T10:00:00.000Z");

describe("isLive / isScheduled", () => {
  it("approved with no go-live time is live", () => {
    expect(isLive({ status: "approved", publish_at: null }, now)).toBe(true);
    expect(isScheduled({ status: "approved", publish_at: null }, now)).toBe(
      false
    );
  });

  it("approved with a future go-live time is hidden until then", () => {
    const ev = { status: "approved", publish_at: "2026-12-10T00:00:00.000Z" };
    expect(isLive(ev, now)).toBe(false);
    expect(isScheduled(ev, now)).toBe(true);
    expect(isLive(ev, new Date("2026-12-10T00:00:00.000Z"))).toBe(true);
  });

  it("past go-live time is live; non-approved never is", () => {
    expect(
      isLive(
        { status: "approved", publish_at: "2026-12-01T00:00:00.000Z" },
        now
      )
    ).toBe(true);
    expect(isLive({ status: "pending_approval", publish_at: null }, now)).toBe(
      false
    );
    expect(
      isScheduled(
        { status: "rejected", publish_at: "2027-01-01T00:00:00.000Z" },
        now
      )
    ).toBe(false);
  });

  it("builds the PostgREST filter", () => {
    expect(liveFilter(now)).toBe(
      "publish_at.is.null,publish_at.lte.2026-12-07T10:00:00.000Z"
    );
  });
});

describe("admin event go-live field", () => {
  const base = {
    name: "Hack Night",
    start_datetime: "2026-12-20T10:00:00.000Z",
    end_datetime: "2026-12-20T18:00:00.000Z",
  };
  it("accepts a go-live time or null, rejects junk", () => {
    expect(
      adminCreateEventSchema.safeParse({
        ...base,
        publish_at: "2026-12-10T09:00:00.000Z",
      }).success
    ).toBe(true);
    expect(
      adminCreateEventSchema.safeParse({ ...base, publish_at: null }).success
    ).toBe(true);
    expect(
      adminCreateEventSchema.safeParse({ ...base, publish_at: "next week" })
        .success
    ).toBe(false);
  });
});
