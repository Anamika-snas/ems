import { describe, expect, it } from "vitest";
import {
  DEFAULT_WEIGHTS,
  clubStatusOf,
  findClashes,
  overlaps,
  scoreClubs,
  semesterLabel,
  semesterOf,
  semesterRange,
  type ClubFacts,
} from "@/lib/admin/governance";
import { isForReader, type Announcement } from "@/lib/announcements";
import { budgetRequestSchema } from "@/lib/admin/budget";
import { bookingSchema } from "@/lib/admin/resources";
import { adminAnnouncementSchema, eventReviewSchema } from "@/lib/api/schemas";
import { ADMIN_GROUPS, findTab, groupOf } from "@/lib/admin/nav";
import { eventStage } from "@/lib/events/lifecycle";

const facts = (o: Partial<ClubFacts> & { club_id: string }): ClubFacts => ({
  name: o.club_id,
  events: 0,
  registrations: 0,
  attended: 0,
  members: 0,
  activity_posts: 0,
  winners_declared: 0,
  certificates: 0,
  collaborations: 0,
  budget_allocated: 0,
  budget_spent: 0,
  ...o,
});

describe("club status", () => {
  it("reads the status column, else falls back to is_active", () => {
    expect(clubStatusOf({ status: "suspended", is_active: false })).toBe(
      "suspended"
    );
    expect(clubStatusOf({ is_active: false })).toBe("inactive");
    expect(clubStatusOf({})).toBe("active");
    expect(clubStatusOf({ status: "nonsense", is_active: true })).toBe(
      "active"
    );
  });
});

describe("semesters", () => {
  it("puts July–December in the odd semester and January–June in the even one", () => {
    expect(semesterOf("2026-09-10T10:00:00+05:30")).toBe("odd-2026");
    expect(semesterOf("2027-03-01T10:00:00+05:30")).toBe("even-2026");
  });
  it("judges the date in India time", () => {
    // 31 Dec 23:30 IST is still December in India (18:00 UTC).
    expect(semesterOf("2026-12-31T23:30:00+05:30")).toBe("odd-2026");
    // 1 Jan 00:30 IST is 31 Dec in UTC, but January in India.
    expect(semesterOf("2027-01-01T00:30:00+05:30")).toBe("even-2026");
  });
  it("labels and ranges", () => {
    expect(semesterLabel("odd-2026")).toBe("Odd 2026-27 (Jul–Dec)");
    expect(semesterRange("even-2026")).toEqual({
      from: "2027-01-01",
      to: "2027-06-30",
    });
    expect(semesterRange("bad")).toBeNull();
  });
});

describe("club score", () => {
  it("gives the best club 100% of each metric and is reproducible", () => {
    const out = scoreClubs(
      [
        facts({
          club_id: "a",
          events: 4,
          registrations: 200,
          attended: 150,
          members: 40,
          activity_posts: 10,
          certificates: 20,
        }),
        facts({
          club_id: "b",
          events: 2,
          registrations: 100,
          attended: 50,
          members: 20,
          activity_posts: 5,
          certificates: 10,
        }),
      ],
      DEFAULT_WEIGHTS
    );
    expect(out[0].club_id).toBe("a");
    expect(out[0].parts.events).toBe(1);
    expect(out[1].parts.events).toBe(0.5);
    // Attendance is a rate, not scaled to the best club.
    expect(out[1].parts.attendance).toBe(0.5);
    expect(out[0].score).toBeGreaterThan(out[1].score);
    expect(out[0].score).toBeLessThanOrEqual(100);
  });
  it("follows the weights, and a zero weight drops the metric", () => {
    const list = [
      facts({ club_id: "events", events: 5 }),
      facts({ club_id: "members", members: 50 }),
    ];
    const onlyMembers = {
      ...DEFAULT_WEIGHTS,
      events: 0,
      participation: 0,
      attendance: 0,
      engagement: 0,
      outcomes: 0,
      members: 10,
    };
    expect(scoreClubs(list, onlyMembers)[0].club_id).toBe("members");
    expect(scoreClubs(list, onlyMembers)[0].score).toBe(100);
  });
  it("flags clubs with no events and no posts as inactive, and copes with all-zero data", () => {
    const out = scoreClubs([facts({ club_id: "x" })], DEFAULT_WEIGHTS);
    expect(out[0].inactive).toBe(true);
    expect(out[0].score).toBe(0);
  });
});

describe("clash detection", () => {
  const base = { club: "c" };
  it("finds the same venue at overlapping times, ignoring case and spacing", () => {
    const out = findClashes([
      {
        ...base,
        id: "1",
        name: "A",
        venue: "Main Auditorium",
        start: "2026-12-20T10:00:00Z",
        end: "2026-12-20T12:00:00Z",
      },
      {
        ...base,
        id: "2",
        name: "B",
        venue: "main  auditorium",
        start: "2026-12-20T11:00:00Z",
        end: "2026-12-20T13:00:00Z",
      },
      {
        ...base,
        id: "3",
        name: "C",
        venue: "Main Auditorium",
        start: "2026-12-20T12:00:00Z",
        end: "2026-12-20T14:00:00Z",
      },
    ]);
    // 1↔2 and 2↔3 overlap; 1 ends exactly when 3 starts (no clash).
    expect(out.map((c) => [c.a.id, c.b.id])).toEqual([
      ["1", "2"],
      ["2", "3"],
    ]);
    expect(out.every((c) => c.kind === "venue")).toBe(true);
  });
  it("finds duplicate submissions and treats a missing end as two hours", () => {
    const out = findClashes([
      {
        ...base,
        id: "1",
        name: "Hack Night",
        venue: "Lab 1",
        start: "2026-12-20T10:00:00Z",
      },
      {
        ...base,
        id: "2",
        name: "hack night",
        venue: "Lab 2",
        start: "2026-12-20T10:00:00Z",
      },
      {
        ...base,
        id: "3",
        name: "Other",
        venue: "Lab 1",
        start: "2026-12-20T11:30:00Z",
      },
    ]);
    expect(out.find((c) => c.kind === "duplicate")).toBeTruthy();
    expect(out.find((c) => c.kind === "venue" && c.b.id === "3")).toBeTruthy();
  });
  it("overlaps() is end-exclusive", () => {
    expect(
      overlaps(
        "2026-01-01T10:00Z",
        "2026-01-01T11:00Z",
        "2026-01-01T11:00Z",
        "2026-01-01T12:00Z"
      )
    ).toBe(false);
    expect(
      overlaps(
        "2026-01-01T10:00Z",
        "2026-01-01T11:01Z",
        "2026-01-01T11:00Z",
        "2026-01-01T12:00Z"
      )
    ).toBe(true);
  });
});

describe("announcement audience", () => {
  const a = (o: Partial<Announcement>): Announcement => ({
    id: "1",
    title: "t",
    body: "b",
    audience: "all",
    kind: "general",
    targets: {},
    publish_at: null,
    expires_at: null,
    club_id: null,
    club_name: null,
    event_id: null,
    event_name: null,
    is_active: true,
    created_at: "2026-12-01T00:00:00Z",
    ...o,
  });
  const now = Date.parse("2026-12-15T00:00:00Z");
  const student = { id: "s", role: "student" as const, departments: ["cse"] };
  const club = { id: "club1", role: "club" as const };
  const faculty = { id: "f", role: "faculty" as const };

  it("hides scheduled, expired and hidden notices", () => {
    expect(
      isForReader(a({ publish_at: "2026-12-20T00:00:00Z" }), student, now)
    ).toBe(false);
    expect(
      isForReader(a({ expires_at: "2026-12-10T00:00:00Z" }), student, now)
    ).toBe(false);
    expect(isForReader(a({ is_active: false }), student, now)).toBe(false);
    expect(
      isForReader(
        a({
          publish_at: "2026-12-10T00:00:00Z",
          expires_at: "2026-12-20T00:00:00Z",
        }),
        student,
        now
      )
    ).toBe(true);
  });
  it("matches roles, selected clubs and departments", () => {
    expect(isForReader(a({ audience: "faculty" }), faculty, now)).toBe(true);
    expect(isForReader(a({ audience: "faculty" }), student, now)).toBe(false);
    expect(
      isForReader(
        a({ audience: "selected_clubs", targets: { clubs: ["club1"] } }),
        club,
        now
      )
    ).toBe(true);
    expect(
      isForReader(
        a({ audience: "selected_clubs", targets: { clubs: ["club2"] } }),
        club,
        now
      )
    ).toBe(false);
    expect(
      isForReader(
        a({ audience: "departments", targets: { departments: ["cse"] } }),
        student,
        now
      )
    ).toBe(true);
    expect(
      isForReader(
        a({ audience: "departments", targets: { departments: ["ece"] } }),
        student,
        now
      )
    ).toBe(false);
    expect(
      isForReader(a({ audience: "clubs" }), { id: "x", role: "admin" }, now)
    ).toBe(true);
  });
});

describe("input rules", () => {
  it("announcements need targets for targeted audiences and a sensible expiry", () => {
    const ok = { title: "Deadline", body: "Submit by Friday" };
    expect(
      adminAnnouncementSchema.safeParse({ ...ok, audience: "selected_clubs" })
        .success
    ).toBe(false);
    expect(
      adminAnnouncementSchema.safeParse({
        ...ok,
        audience: "selected_clubs",
        targets: { clubs: ["3f1c2a3e-2d0c-4f7a-9e55-1c2b3d4e5f60"] },
      }).success
    ).toBe(true);
    expect(
      adminAnnouncementSchema.safeParse({
        ...ok,
        expires_at: "2020-01-01T00:00:00+05:30",
      }).success
    ).toBe(false);
  });
  it("cancelling, rejecting or asking for changes needs a note", () => {
    expect(eventReviewSchema.safeParse({ action: "cancel" }).success).toBe(
      false
    );
    expect(
      eventReviewSchema.safeParse({
        action: "cancel",
        feedback: "Venue flooded",
      }).success
    ).toBe(true);
    expect(
      eventReviewSchema.safeParse({ action: "request_changes", feedback: "x" })
        .success
    ).toBe(false);
    expect(eventReviewSchema.safeParse({ action: "approve" }).success).toBe(
      true
    );
  });
  it("budget requests need a positive amount and https documents", () => {
    const base = {
      semester: "odd-2026",
      category: "food",
      description: "Snacks for 200",
    };
    expect(
      budgetRequestSchema.safeParse({ ...base, amount_requested: 0 }).success
    ).toBe(false);
    expect(
      budgetRequestSchema.safeParse({ ...base, amount_requested: 5000 }).success
    ).toBe(true);
    expect(
      budgetRequestSchema.safeParse({
        ...base,
        amount_requested: 5000,
        documents: [{ url: "http://x.com/a.pdf", name: "q" }],
      }).success
    ).toBe(false);
    expect(
      budgetRequestSchema.safeParse({
        ...base,
        semester: "2026",
        amount_requested: 5,
      }).success
    ).toBe(false);
  });
  it("bookings must end after they start and last at most a week", () => {
    const r = {
      resource_id: "3f1c2a3e-2d0c-4f7a-9e55-1c2b3d4e5f60",
      purpose: "Hackathon",
    };
    expect(
      bookingSchema.safeParse({
        ...r,
        starts_at: "2026-12-20T10:00:00+05:30",
        ends_at: "2026-12-20T09:00:00+05:30",
      }).success
    ).toBe(false);
    expect(
      bookingSchema.safeParse({
        ...r,
        starts_at: "2026-12-20T10:00:00+05:30",
        ends_at: "2026-12-30T10:00:00+05:30",
      }).success
    ).toBe(false);
    expect(
      bookingSchema.safeParse({
        ...r,
        starts_at: "2026-12-20T10:00:00+05:30",
        ends_at: "2026-12-20T18:00:00+05:30",
      }).success
    ).toBe(true);
  });
});

describe("admin navigation and event stage", () => {
  it("keeps old tab links working and defaults to the dashboard", () => {
    expect(findTab("clubs").title).toBe("All clubs");
    expect(findTab("approvals").label).toBe("Event approvals");
    expect(findTab(null).tab).toBe("dashboard");
    expect(findTab("nope").tab).toBe("dashboard");
    expect(groupOf("budget").id).toBe("operations");
    const tabs = ADMIN_GROUPS.flatMap((g) => g.tabs.map((t) => t.tab));
    expect(new Set(tabs).size).toBe(tabs.length);
  });
  it("a cancelled event has its own stage", () => {
    expect(
      eventStage({
        status: "cancelled",
        start_datetime: "2030-01-01T00:00:00Z",
      })
    ).toBe("cancelled");
  });
});
