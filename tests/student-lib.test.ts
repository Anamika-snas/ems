import { describe, expect, it } from "vitest";
import { cancellationRule } from "@/lib/events/cancellation";
import { filterEvents, NO_FILTERS } from "@/lib/student/filter-events";
import { applicationsOpen, feedbackAverages } from "@/lib/student/schemas";
import { fromLocalInput, toLocalInput } from "@/components/organizer/ist-input";
import type { ExploreEvent } from "@/types/api";

const NOW = Date.parse("2026-12-15T06:00:00Z");
const at = (d: number) => new Date(NOW + d * 86_400_000).toISOString();

describe("cancellationRule", () => {
  it("ends at the start unless the club set an earlier time", () => {
    const e = { start_datetime: at(2) };
    expect(cancellationRule(e, false, NOW)).toEqual({
      ok: true,
      reason: null,
      until: at(2),
    });
    const early = { ...e, cancellation_closes_at: at(1) };
    expect(cancellationRule(early, false, NOW).until).toBe(at(1));
    expect(
      cancellationRule({ ...e, cancellation_closes_at: at(-1) }, false, NOW).ok
    ).toBe(false);
    // A time after the start never keeps cancelling open.
    expect(
      cancellationRule(
        { start_datetime: at(-1), cancellation_closes_at: at(1) },
        false,
        NOW
      ).ok
    ).toBe(false);
  });
  it("is off when the club says so or after check-in", () => {
    const e = { start_datetime: at(2) };
    expect(
      cancellationRule({ ...e, allow_cancellation: false }, false, NOW).ok
    ).toBe(false);
    expect(cancellationRule(e, true, NOW).ok).toBe(false);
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

describe("filterEvents", () => {
  const list = [
    ev("soon", { mode: "online", category: "workshop" }),
    ev("later", {
      start_datetime: at(20),
      end_datetime: at(21),
      registrations: 9,
      can_register: false,
    }),
    ev("old", { start_datetime: at(-9), end_datetime: at(-8) }),
    ev("running", { start_datetime: at(-1), end_datetime: at(1) }),
  ];
  const ids = (f: object) =>
    filterEvents(list, { ...NO_FILTERS, ...f }, NOW).map((e) => e.id);
  it("filters by date, mode, category, search and open registration", () => {
    expect(ids({})).toEqual(["running", "soon", "later"]);
    expect(ids({ when: "past" })).toEqual(["old"]);
    expect(ids({ when: "week" })).toEqual(["running", "soon"]);
    expect(ids({ when: "today" })).toEqual(["running"]);
    expect(ids({ mode: "online" })).toEqual(["soon"]);
    expect(ids({ category: "workshop" })).toEqual(["soon"]);
    expect(ids({ q: "LAT" })).toEqual(["later"]);
    expect(ids({ openOnly: true })).toEqual(["running", "soon"]);
  });
  it("sorts", () => {
    expect(ids({ when: "any", sort: "popular" })[0]).toBe("later");
    expect(ids({ when: "any", sort: "newest" })[0]).toBe("later");
    expect(ids({ when: "any" }).at(-1)).toBe("old");
  });
});

describe("small rules", () => {
  it("applications are open only in apply mode, before the close", () => {
    expect(applicationsOpen({ join_mode: "open" }, NOW)).toBe(false);
    expect(applicationsOpen({ join_mode: "apply" }, NOW)).toBe(true);
    expect(
      applicationsOpen(
        { join_mode: "apply", recruitment_closes_at: at(-1) },
        NOW
      )
    ).toBe(false);
  });
  it("averages skip ratings left blank", () => {
    const r = { overall: 5, organization: 4, speaker: null, venue: 3 };
    expect(feedbackAverages([r, { ...r, overall: 4, venue: null }])).toEqual({
      overall: 4.5,
      organization: 4,
      speaker: null,
      venue: 3,
    });
  });
  it("time inputs are college time both ways", () => {
    expect(toLocalInput("2026-12-15T06:00:00Z")).toBe("2026-12-15T11:30");
    expect(fromLocalInput("2026-12-15T11:30")).toBe("2026-12-15T06:00:00.000Z");
  });
});
