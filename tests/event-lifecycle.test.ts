/**
 * tests/event-lifecycle.test.ts
 *
 * Event stages over time, and who may register.
 */

import { describe, it, expect } from "vitest";
import { eventStage, hasEnded } from "@/lib/events/lifecycle";
import { checkRegistration } from "@/lib/events/registration-rules";

const now = new Date("2026-12-08T10:00:00Z");
const at = (h: number) => new Date(now.getTime() + h * 3600e3).toISOString();

const live = {
  status: "approved",
  publish_at: null,
  start_datetime: at(48),
  end_datetime: at(52),
};

describe("eventStage", () => {
  it("follows the stored review states", () => {
    expect(eventStage({ status: "draft" }, now)).toBe("draft");
    expect(eventStage({ status: "pending_approval" }, now)).toBe("submitted");
    expect(eventStage({ status: "under_review" }, now)).toBe("under_review");
    expect(eventStage({ status: "rejected" }, now)).toBe("rejected");
  });

  it("approved but not yet live", () => {
    expect(eventStage({ ...live, publish_at: at(5) }, now)).toBe("approved");
  });

  it("walks through registration, the event and results", () => {
    expect(eventStage({ ...live, registration_opens_at: at(2) }, now)).toBe(
      "published"
    );
    expect(eventStage(live, now)).toBe("registration_open");
    expect(eventStage({ ...live, registration_closes_at: at(-1) }, now)).toBe(
      "registration_closed"
    );
    expect(
      eventStage({ ...live, start_datetime: at(-1), end_datetime: at(2) }, now)
    ).toBe("ongoing");
    const done = { ...live, start_datetime: at(-5), end_datetime: at(-2) };
    expect(eventStage(done, now)).toBe("completed");
    expect(hasEnded(done, now)).toBe(true);
    expect(eventStage({ ...done, results_status: "published" }, now)).toBe(
      "results_published"
    );
    expect(eventStage({ ...done, archived_at: at(-1) }, now)).toBe("archived");
  });
});

describe("checkRegistration", () => {
  const cse3 = { email: "24r21a0501@mlrit.ac.in" }; // CSE, 3rd year in Dec 2026
  const ece2 = { email: "25r21a0401@mlrit.ac.in" }; // ECE, 2nd year

  it("only students can register", () => {
    expect(
      checkRegistration(live, { email: "club@x.in", role: "club" }, 0, now)
    ).toMatchObject({ ok: false, code: "not_student" });
    expect(
      checkRegistration(live, { ...cse3, role: "student" }, 0, now)
    ).toEqual({ ok: true });
  });

  it("needs an open window", () => {
    expect(
      checkRegistration({ ...live, registration_opens_at: at(1) }, cse3, 0, now)
    ).toMatchObject({
      ok: false,
      code: "not_open_yet",
    });
    expect(
      checkRegistration(
        { ...live, registration_closes_at: at(-1) },
        cse3,
        0,
        now
      )
    ).toMatchObject({
      ok: false,
      code: "closed",
    });
    expect(
      checkRegistration({ status: "pending_approval" }, cse3, 0, now)
    ).toMatchObject({
      ok: false,
      code: "not_live",
    });
    expect(checkRegistration(live, cse3, 0, now)).toEqual({ ok: true });
  });

  it("stops at the participant limit", () => {
    expect(
      checkRegistration({ ...live, max_participants: 2 }, cse3, 2, now)
    ).toMatchObject({
      code: "full",
    });
    expect(
      checkRegistration({ ...live, max_participants: 2 }, cse3, 1, now).ok
    ).toBe(true);
  });

  it("checks year and branch from the roll number", () => {
    const only3rdCse = {
      ...live,
      eligible_years: [3],
      eligible_branches: ["CSE"],
    };
    expect(checkRegistration(only3rdCse, cse3, 0, now).ok).toBe(true);
    expect(checkRegistration(only3rdCse, ece2, 0, now)).toMatchObject({
      code: "year",
      reason: "Only for 3rd years.",
    });
    expect(
      checkRegistration(
        { ...live, eligible_branches: ["CSE", "IT"] },
        ece2,
        0,
        now
      )
    ).toMatchObject({ code: "branch", reason: "Only for CSE, IT students." });
    expect(
      checkRegistration(only3rdCse, { email: "someone@gmail.com" }, 0, now)
    ).toMatchObject({ code: "no_roll" });
  });
});

import { submitProblems } from "@/lib/events/submit-check";

describe("submitProblems", () => {
  const ready = {
    name: "Hack Night",
    description: "A 12-hour hackathon for all branches.",
    category: "hackathon",
    club_id: "c1",
    organising_department_id: "d1",
    start_datetime: "2027-01-10T04:00:00Z",
    end_datetime: "2027-01-10T16:00:00Z",
    event_mode: "in_person",
    venue: "Seminar hall",
    contact_email: "club@mlrit.ac.in",
  };

  it("accepts a complete event", () => {
    expect(submitProblems(ready)).toEqual([]);
  });

  it("lists what is missing", () => {
    expect(submitProblems({ ...ready, category: null, venue: "" })).toEqual([
      "Pick a category.",
      "Add the venue.",
    ]);
    expect(
      submitProblems({ ...ready, event_mode: "online", venue: null })
    ).toEqual(["Add the online meeting link."]);
    expect(
      submitProblems({
        ...ready,
        participation: "team",
        team_min: 4,
        team_max: 2,
      })
    ).toEqual(["Team max size must be at least the min size."]);
    expect(
      submitProblems({
        ...ready,
        registration_closes_at: "2027-01-11T00:00:00Z",
      })
    ).toEqual(["Registration must close before the event ends."]);
  });
});
