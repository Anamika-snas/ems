/**
 * lib/excel/college-report-workbook.ts
 *
 * One Excel file of the admin's college report (NAAC / IIC evidence):
 * Summary, Events, By branch, By year, By club and Winners sheets.
 * Browser only; the xlsx writer is loaded on demand.
 */

import type { Row } from "write-excel-file/browser";
import type { CollegeReport } from "@/lib/reports/college-report";

const HEAD = { fontWeight: "bold" as const, backgroundColor: "#EDE7FF" };
const header = (titles: string[]): Row =>
  titles.map((value) => ({ value, ...HEAD }));
const widths = (...w: number[]) => w.map((width) => ({ width }));

/** "7 Dec 2026" in college time. */
export function reportDate(iso: string | null) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}

export async function downloadCollegeReport(
  report: CollegeReport,
  period: { label: string; from: string; to: string }
) {
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  const s = report.summary;
  const place = (p: number) => ["1st", "2nd", "3rd"][p - 1] ?? `${p}th`;

  await writeXlsxFile([
    {
      sheet: "Summary",
      data: [
        [{ value: "MLRIT — Events report", fontWeight: "bold" }],
        [period.label],
        [`${period.from} to ${period.to}`],
        [""],
        header(["Measure", "Count"]),
        ["Events held", s.events],
        ["Clubs that held events", s.clubs],
        ["Registrations", s.registrations],
        ["Attendance (entries)", s.attendance],
        ["Different students who attended", s.students],
        ["Winners declared", s.winners],
        [""],
        [`Made on ${reportDate(new Date().toISOString())}`],
      ],
      columns: widths(36, 12),
    },
    {
      sheet: "Events",
      data: [
        header([
          "#",
          "Event",
          "Date",
          "Club",
          "Venue",
          "Registered",
          "Attended",
          "Winners",
        ]),
        ...report.events.map(
          (e, i) =>
            [
              i + 1,
              e.name,
              reportDate(e.date),
              e.club,
              e.venue ?? "",
              e.registrations,
              e.attended,
              e.winners,
            ] as Row
        ),
      ],
      columns: widths(5, 36, 14, 24, 22, 11, 10, 9),
      stickyRowsCount: 1,
    },
    {
      sheet: "By branch",
      data: [
        header([
          "Branch",
          "Registrations",
          "Attendance",
          "Different students",
          "Winners",
        ]),
        ...report.byBranch.map(
          (b) =>
            [
              b.branch,
              b.registrations,
              b.attendance,
              b.students,
              b.winners,
            ] as Row
        ),
      ],
      columns: widths(16, 14, 12, 18, 9),
      stickyRowsCount: 1,
    },
    {
      sheet: "By year",
      data: [
        header([
          "Year of study",
          "Attendance",
          "Different students",
          "Winners",
        ]),
        ...report.byYear.map(
          (y) => [y.year, y.attendance, y.students, y.winners] as Row
        ),
      ],
      columns: widths(14, 12, 18, 9),
      stickyRowsCount: 1,
    },
    {
      sheet: "By club",
      data: [
        header(["Club", "Events", "Attendance", "Winners"]),
        ...report.byClub.map(
          (c) => [c.club, c.events, c.attendance, c.winners] as Row
        ),
      ],
      columns: widths(28, 8, 12, 9),
      stickyRowsCount: 1,
    },
    {
      sheet: "Winners",
      data: [
        header([
          "Event",
          "Date",
          "Club",
          "Place",
          "Prize",
          "Name",
          "Roll No",
          "Branch",
          "Year",
          "Section",
          "Team",
        ]),
        ...report.winners.map(
          (w) =>
            [
              w.event,
              reportDate(w.date),
              w.club,
              place(w.position),
              w.prize ?? "",
              w.name,
              w.roll_no ?? "",
              w.branch ?? "",
              w.year_of_study ?? "",
              w.section ?? "",
              w.team_name ?? "",
            ] as Row
        ),
      ],
      columns: widths(32, 14, 22, 7, 16, 26, 13, 12, 6, 8, 20),
      stickyRowsCount: 1,
    },
  ]).toFile(`mlrit-events-report-${period.from}-to-${period.to}.xlsx`);
}
