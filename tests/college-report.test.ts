/**
 * tests/college-report.test.ts
 *
 * Semester / academic-year presets and the report numbers.
 */

import { describe, it, expect } from "vitest";
import {
  buildReport,
  reportPeriods,
  UNKNOWN,
} from "@/lib/reports/college-report";

describe("reportPeriods", () => {
  it("offers this and last academic year, split by semester", () => {
    const p = reportPeriods(new Date(2026, 11, 7));
    expect(p[0]).toMatchObject({
      label: "Academic year 2026-27",
      from: "2026-07-01",
      to: "2027-06-30",
    });
    expect(p[1]).toMatchObject({ from: "2026-07-01", to: "2026-12-31" });
    expect(p[2]).toMatchObject({ from: "2027-01-01", to: "2027-06-30" });
    expect(p[3].label).toBe("Academic year 2025-26");
    expect(p).toHaveLength(6);
  });
});

describe("buildReport", () => {
  const events = [
    {
      id: "e2",
      name: "Hackathon",
      club_name: "Coding Club",
      start_datetime: "2026-09-10T04:30:00Z",
      venue: "Lab",
    },
    {
      id: "e1",
      name: "Orientation",
      club_name: null,
      start_datetime: "2026-08-01T04:30:00Z",
      venue: null,
    },
  ];
  const report = buildReport({
    events,
    registrations: [
      {
        event_id: "e2",
        email: "24r21a0501@mlrit.ac.in",
        registration_status: "approved",
        pass_type: "general",
      },
      {
        event_id: "e2",
        email: "24r21a0401@mlrit.ac.in",
        registration_status: "pending",
        pass_type: "general",
      },
      {
        event_id: "e2",
        email: "x@gmail.com",
        registration_status: "rejected",
        pass_type: "general",
      },
      {
        event_id: "e2",
        email: "y@gmail.com",
        registration_status: "approved",
        pass_type: "waitlist",
      },
      {
        event_id: "other",
        email: "z@mlrit.ac.in",
        registration_status: "approved",
        pass_type: "general",
      },
    ],
    attendance: [
      {
        event_id: "e2",
        roll_no: "24R21A0501",
        email: null,
        branch: "CSE",
        year_of_study: 3,
      },
      {
        event_id: "e2",
        roll_no: null,
        email: "24r21a0401@mlrit.ac.in",
        branch: null,
        year_of_study: null,
      },
      {
        event_id: "e1",
        roll_no: "24R21A0501",
        email: null,
        branch: "CSE",
        year_of_study: 3,
      },
      {
        event_id: "e1",
        roll_no: null,
        email: null,
        branch: null,
        year_of_study: null,
      },
    ],
    winners: [
      {
        event_id: "e2",
        position: 1,
        prize: "Winner",
        name: "Asha",
        roll_no: "24R21A0501",
        team_name: null,
        branch: "CSE",
        year_of_study: 3,
        section: "A",
      },
    ],
  });

  it("counts the summary", () => {
    expect(report.summary).toEqual({
      events: 2,
      clubs: 1,
      registrations: 2, // rejected, waitlist and other events left out
      attendance: 4,
      students: 2, // same roll twice counts once; no roll/email not counted
      winners: 1,
    });
  });

  it("lists events by date with their numbers", () => {
    expect(
      report.events.map((e) => [
        e.name,
        e.club,
        e.registrations,
        e.attended,
        e.winners,
      ])
    ).toEqual([
      ["Orientation", "Institution", 0, 2, 0],
      ["Hackathon", "Coding Club", 2, 2, 1],
    ]);
  });

  it("splits by branch, using roll or college email when branch is blank", () => {
    expect(report.byBranch).toEqual([
      {
        branch: "CSE",
        registrations: 1,
        attendance: 2,
        students: 1,
        winners: 1,
      },
      {
        branch: "ECE",
        registrations: 1,
        attendance: 1,
        students: 1,
        winners: 0,
      },
      {
        branch: UNKNOWN,
        registrations: 0,
        attendance: 1,
        students: 0,
        winners: 0,
      },
    ]);
  });

  it("splits by year and club", () => {
    expect(
      report.byYear.map((y) => [y.year, y.attendance, y.students])
    ).toEqual([
      ["Year 3", 3, 2], // year from the roll / college email when not stored
      [UNKNOWN, 1, 0],
    ]);
    expect(report.byClub).toEqual([
      { club: "Coding Club", events: 1, attendance: 2, winners: 1 },
      { club: "Institution", events: 1, attendance: 2, winners: 0 },
    ]);
    expect(report.winners[0]).toMatchObject({
      event: "Hackathon",
      club: "Coding Club",
      name: "Asha",
    });
  });
});
