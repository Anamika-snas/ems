/**
 * lib/reports/sample-report.ts
 *
 * Made-up rows for the click-through demo (lib/demo.ts), so the Reports tab
 * shows what a real report looks like without signing in. Never used for a
 * signed-in admin.
 */

import { buildReport, type CollegeReport } from "@/lib/reports/college-report";

export function sampleReport(from: string): CollegeReport {
  const y = Number(from.slice(0, 4)) || new Date().getFullYear();
  const yy = String(y - 2000 - 2).padStart(2, "0"); // 3rd-year students
  const roll = (branch: string, n: number) =>
    `${yy}R21A${branch}${String(n).padStart(2, "0")}`;
  const events = [
    {
      id: "s1",
      name: "Freshers Orientation",
      club_name: null,
      start_datetime: `${from}T04:30:00Z`,
      venue: "Auditorium",
    },
    {
      id: "s2",
      name: "24-hour Hackathon",
      club_name: "Coding Club",
      start_datetime: `${from.slice(0, 8)}20T04:30:00Z`,
      venue: "CSE Block Lab 3",
    },
    {
      id: "s3",
      name: "Robotics Workshop",
      club_name: "Robotics Club",
      start_datetime: `${from.slice(0, 8)}25T04:30:00Z`,
      venue: "ECE Seminar Hall",
    },
  ];
  const branches = ["05", "05", "05", "04", "04", "66", "67", "12", "02", "03"];
  const attendance = events.flatMap((e, ei) =>
    branches.map((b, i) => ({
      event_id: e.id,
      roll_no: roll(b, i + ei * 3 + 1),
      email: null,
      branch: null,
      year_of_study: null,
    }))
  );
  const registrations = attendance.map((a) => ({
    event_id: a.event_id,
    email: `${a.roll_no!.toLowerCase()}@mlrit.ac.in`,
    registration_status: "approved",
    pass_type: "general",
  }));
  const winners = [
    {
      event_id: "s2",
      position: 1,
      prize: "Winner",
      name: "Sample Student A",
      roll_no: roll("05", 4),
      team_name: "Byte Squad",
      branch: "CSE",
      year_of_study: 3,
      section: "A",
    },
    {
      event_id: "s2",
      position: 2,
      prize: "Runner up",
      name: "Sample Student B",
      roll_no: roll("66", 9),
      team_name: null,
      branch: "CSE (AI&ML)",
      year_of_study: 3,
      section: "B",
    },
    {
      event_id: "s3",
      position: 1,
      prize: "Best design",
      name: "Sample Student C",
      roll_no: roll("04", 7),
      team_name: null,
      branch: "ECE",
      year_of_study: 3,
      section: "C",
    },
  ];
  return buildReport({ events, registrations, attendance, winners });
}
