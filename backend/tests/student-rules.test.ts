import { describe, expect, it } from "vitest";
import { detailChanges } from "@/lib/events/change-notice";
import { suggestEvents } from "@/lib/student/suggest";
import type { ExploreEvent } from "@/types/api";

const NOW = Date.parse("2026-12-15T06:00:00Z");
const at = (d: number) => new Date(NOW + d * 86_400_000).toISOString();

describe("detailChanges", () => {
  const e = { venue: "Hall A", start_datetime: at(1), end_datetime: at(2) };
  it("says nothing for the same moment written differently", () => {
    expect(
      detailChanges(e, {
        ...e,
        venue: " Hall A ",
        start_datetime: at(1).replace("Z", "+00:00"),
      })
    ).toEqual([]);
  });
  it("names each change", () => {
    const out = detailChanges(e, {
      venue: "Hall B",
      start_datetime: at(3),
      end_datetime: at(4),
    });
    expect(out).toHaveLength(3);
    expect(out[0]).toBe("New venue: Hall B.");
  });
});

const ev = (id: string, o: Partial<ExploreEvent>): ExploreEvent =>
  ({
    id,
    name: id,
    description: null,
    venue: null,
    theme: null,
    club: null,
    club_id: null,
    category: null,
    department_id: null,
    mode: "in_person",
    start_datetime: at(1),
    end_datetime: at(1.1),
    registrations: 0,
    can_register: true,
    registered: false,
    target_department_ids: [],
    ...o,
  }) as ExploreEvent;

describe("suggestEvents", () => {
  it("ranks interests, then department and clubs, and drops the rest", () => {
    const out = suggestEvents(
      [
        ev("plain", {}),
        ev("dept", { target_department_ids: ["d1"], start_datetime: at(3) }),
        ev("liked", { category: "hackathon", start_datetime: at(9) }),
        ev("mine", { registered: true }),
        ev("shut", { can_register: false }),
      ],
      { interests: ["hackathon"], departmentId: "d1", clubIds: [] }
    );
    expect(out.map((e) => e.id)).toEqual(["liked", "dept", "plain"]);
  });
});
