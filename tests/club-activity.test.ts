import { describe, expect, it } from "vitest";
import {
  activityInputSchema,
  lifecycleActivities,
  sortFeed,
  toActivity,
} from "@/lib/clubs/activity";

const NOW = Date.parse("2026-03-15T00:00:00Z");
const ev = (over: Record<string, unknown>) => ({
  id: "e1",
  name: "Hack",
  start_datetime: "2026-03-10T04:00:00Z",
  end_datetime: "2026-03-10T12:00:00Z",
  publish_at: "2026-03-01T00:00:00Z",
  created_at: "2026-02-20T00:00:00Z",
  ...over,
});

describe("lifecycle activities", () => {
  it("adds published, finished and results entries", () => {
    const out = lifecycleActivities(
      "c1",
      [ev({})],
      new Map([["e1", "2026-03-12T00:00:00Z"]]),
      NOW
    );
    expect(out.map((a) => a.id)).toEqual([
      "auto-live-e1",
      "auto-done-e1",
      "auto-results-e1",
    ]);
    expect(out.every((a) => a.auto && a.club_id === "c1")).toBe(true);
  });

  it("never announces the future", () => {
    const out = lifecycleActivities(
      "c1",
      [
        ev({
          publish_at: "2026-04-01T00:00:00Z",
          start_datetime: "2026-04-10T04:00:00Z",
          end_datetime: "2026-04-10T12:00:00Z",
        }),
      ],
      new Map(),
      NOW
    );
    expect(out).toEqual([]);
  });

  it("uses creation time when there's no go-live time", () => {
    const [a] = lifecycleActivities(
      "c1",
      [
        ev({
          publish_at: null,
          start_datetime: "2026-04-10T04:00:00Z",
          end_datetime: null,
        }),
      ],
      new Map(),
      NOW
    );
    expect(a.publish_at).toBe("2026-02-20T00:00:00Z");
  });
});

describe("feed", () => {
  it("puts pinned apart, newest first", () => {
    const row = (id: string, at: string, pinned = false) =>
      toActivity({
        id,
        club_id: "c1",
        category: "update",
        title: id,
        body: "",
        media: [],
        pinned,
        publish_at: at,
      });
    const { pinned, rest } = sortFeed([
      row("old", "2026-01-01T00:00:00Z"),
      row("pin", "2025-12-01T00:00:00Z", true),
      row("new", "2026-02-01T00:00:00Z"),
    ]);
    expect(pinned.map((a) => a.id)).toEqual(["pin"]);
    expect(rest.map((a) => a.id)).toEqual(["new", "old"]);
  });

  it("cleans rows from the database", () => {
    const a = toActivity({
      id: 1,
      club_id: "c",
      category: "nope",
      title: "T",
      media: [{ url: "https://x/y.jpg" }, "junk", { caption: "no url" }],
      pinned: 0,
      publish_at: "2026-01-01T00:00:00Z",
      events: [{ id: "e", name: "E", start_datetime: null }],
    });
    expect(a.category).toBe("update");
    expect(a.media).toEqual([{ url: "https://x/y.jpg", caption: "" }]);
    expect(a.event?.name).toBe("E");
  });

  it("validates post input", () => {
    expect(
      activityInputSchema.safeParse({ category: "workshop", title: "  " })
        .success
    ).toBe(false);
    expect(
      activityInputSchema.safeParse({
        category: "workshop",
        title: "Hi",
        media: [{ url: "http://insecure/x.jpg" }],
      }).success
    ).toBe(false);
    const ok = activityInputSchema.parse({
      category: "workshop",
      title: " Hi ",
    });
    expect(ok).toMatchObject({
      title: "Hi",
      body: "",
      media: [],
      pinned: false,
      event_id: null,
    });
  });
});
