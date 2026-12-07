/**
 * lib/excel/results-workbook.ts
 *
 * The Excel template clubs fill in after an event (attendance + winners),
 * reading it back, and the export the admin downloads. Browser only: the
 * xlsx libraries are imported on demand so they never load on other pages.
 *
 * Template layout (sheet names and header titles are matched loosely, so a
 * club can reorder columns or rename "Roll No" to "Roll number"):
 *   Attendance: Name | Roll No | Email | Branch | Year | Section
 *   Winners:    Place | Prize | Name | Roll No | Branch | Year | Section | Team
 *
 * Roll numbers are checked (24R21A0501 shape). Branch and year may be left
 * blank: the server fills them from the roll number.
 */

import type { Row as WriteRow } from "write-excel-file/browser";
import { parseRoll, rollFromEmail, rollProblem } from "@/lib/college/roll";

export type SheetRows = { sheet: string; data: unknown[][] };

export type StudentColumns = {
  branch?: string | null;
  year_of_study?: number | null;
  section?: string | null;
};
export type ParsedAttendee = StudentColumns & {
  name: string;
  roll_no: string | null;
  email: string | null;
};
export type ParsedWinner = StudentColumns & {
  position: number;
  prize: string | null;
  name: string;
  roll_no: string | null;
  team_name: string | null;
};
export type ParsedWorkbook = {
  attendees: ParsedAttendee[];
  winners: ParsedWinner[];
  /** Problems a club should fix, with sheet + row so they can find them. */
  errors: string[];
  hasWinnersSheet: boolean;
};

export const ATTENDANCE_SHEET = "Attendance";
export const WINNERS_SHEET = "Winners";

const HEAD = { fontWeight: "bold" as const, backgroundColor: "#EDE7FF" };

// ── Reading ────────────────────────────────────────────────────────────────

const text = (v: unknown) =>
  v === null || v === undefined
    ? ""
    : v instanceof Date
      ? v.toISOString()
      : String(v).trim();

const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");

/** Column index of the first header matching any alias, or -1. */
function col(header: string[], aliases: string[]) {
  return header.findIndex((h) => aliases.some((a) => norm(h).startsWith(a)));
}

/** "1", 1, "1st", "First", "Winner" → 1; "Runner up" → 2. */
export function parsePlace(v: unknown): number | null {
  const raw = text(v);
  if (!raw) return null;
  const s = norm(raw);
  const words: Record<string, number> = {
    first: 1,
    winner: 1,
    second: 2,
    runnerup: 2,
    third: 3,
  };
  if (s in words) return words[s];
  const n = parseInt(raw, 10);
  return Number.isInteger(n) && n >= 1 && n <= 50 ? n : null;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** "3", 3, "III", "3rd", "3rd year" → 3; blank → null; anything else → NaN. */
export function parseYear(v: unknown): number | null {
  const raw = text(v)
    .toUpperCase()
    .replace(/\s*(YEAR|YR)\s*$/, "")
    .trim();
  if (!raw) return null;
  const roman: Record<string, number> = { I: 1, II: 2, III: 3, IV: 4 };
  if (raw in roman) return roman[raw];
  const n = parseInt(raw, 10);
  return n >= 1 && n <= 4 ? n : NaN;
}

const ROLL_ALIASES = [
  "roll",
  "rollno",
  "hallticket",
  "htno",
  "regno",
  "registration",
];

/** Branch / year / section columns of a header row (−1 when absent). */
function studentCols(header: string[]) {
  return {
    branch: col(header, ["branch", "dept", "department", "course"]),
    year: col(header, ["year", "yr", "yearofstudy"]),
    section: col(header, ["section", "sec"]),
  };
}

/**
 * Reads roll + branch/year/section from a row; pushes an error and returns
 * null when something is wrong.
 */
function readStudent(
  row: unknown[],
  cRoll: number,
  cols: ReturnType<typeof studentCols>,
  where: string,
  errors: string[],
  on: Date
): (StudentColumns & { roll_no: string | null }) | null {
  const roll =
    cRoll >= 0 ? text(row[cRoll]).toUpperCase().replace(/[\s-]/g, "") : "";
  if (roll) {
    const problem = rollProblem(roll, on);
    if (problem) {
      errors.push(`${where}: ${problem}`);
      return null;
    }
  }
  const year = cols.year >= 0 ? parseYear(row[cols.year]) : null;
  if (Number.isNaN(year)) {
    errors.push(
      `${where}: year must be 1, 2, 3 or 4 (got "${text(row[cols.year])}").`
    );
    return null;
  }
  const branch = cols.branch >= 0 ? text(row[cols.branch]).toUpperCase() : "";
  const section =
    cols.section >= 0 ? text(row[cols.section]).toUpperCase() : "";
  return {
    roll_no: roll || null,
    branch: branch ? branch.slice(0, 40) : null,
    year_of_study: year,
    section: section ? section.slice(0, 10) : null,
  };
}

/** The header row: the first row with a "name" column in the first 5 rows. */
function findHeader(data: unknown[][]) {
  for (let i = 0; i < Math.min(5, data.length); i++) {
    const header = (data[i] ?? []).map(text);
    if (col(header, ["name", "studentname", "fullname"]) !== -1) {
      return { index: i, header };
    }
  }
  return null;
}

/** Turns raw sheets into attendance + winners, with readable errors. */
export function parseResultSheets(
  sheets: SheetRows[],
  on = new Date()
): ParsedWorkbook {
  const out: ParsedWorkbook = {
    attendees: [],
    winners: [],
    errors: [],
    hasWinnersSheet: false,
  };
  const byName = (re: RegExp) => sheets.find((s) => re.test(s.sheet));
  const winnersSheet = byName(/winner|result|prize/i);
  // A single-sheet file is treated as the attendance list.
  const attendanceSheet =
    byName(/attend|participant|present/i) ??
    sheets.find(
      (s) => s !== winnersSheet && !/how to|instruction/i.test(s.sheet)
    );

  if (attendanceSheet) {
    const found = findHeader(attendanceSheet.data);
    if (!found) {
      out.errors.push(
        `"${attendanceSheet.sheet}": no "Name" column in the first rows.`
      );
    } else {
      const { index, header } = found;
      const cName = col(header, ["name", "studentname", "fullname"]);
      const cRoll = col(header, ROLL_ALIASES);
      const cEmail = col(header, ["email", "mail"]);
      const cols = studentCols(header);
      attendanceSheet.data.slice(index + 1).forEach((row, i) => {
        const name = text(row[cName]);
        const roll = cRoll >= 0 ? text(row[cRoll]).toUpperCase() : "";
        const email = cEmail >= 0 ? text(row[cEmail]).toLowerCase() : "";
        if (!name && !roll && !email) return; // blank row
        const where = `${attendanceSheet.sheet} row ${index + i + 2}`;
        if (!name) {
          out.errors.push(`${where}: name is missing.`);
          return;
        }
        if (email && !EMAIL_RE.test(email)) {
          out.errors.push(`${where}: "${email}" is not a valid email.`);
          return;
        }
        const student = readStudent(row, cRoll, cols, where, out.errors, on);
        if (!student) return;
        out.attendees.push({
          ...student,
          name: name.slice(0, 120),
          // A college email gives the roll number when the cell is blank.
          roll_no: student.roll_no ?? rollFromEmail(email),
          email: email || null,
        });
      });
    }
  }

  if (winnersSheet) {
    out.hasWinnersSheet = true;
    const found = findHeader(winnersSheet.data);
    if (!found) {
      out.errors.push(
        `"${winnersSheet.sheet}": no "Name" column in the first rows.`
      );
    } else {
      const { index, header } = found;
      const cPlace = col(header, ["place", "position", "rank"]);
      const cPrize = col(header, ["prize", "title", "award", "category"]);
      const cName = col(header, ["name", "studentname", "fullname"]);
      const cRoll = col(header, ROLL_ALIASES);
      const cTeam = col(header, ["team", "group"]);
      const cols = studentCols(header);
      winnersSheet.data.slice(index + 1).forEach((row, i) => {
        const name = text(row[cName]);
        const rawPlace = cPlace >= 0 ? row[cPlace] : null;
        const prize = cPrize >= 0 ? text(row[cPrize]) : "";
        const roll = cRoll >= 0 ? text(row[cRoll]).toUpperCase() : "";
        const team = cTeam >= 0 ? text(row[cTeam]) : "";
        // Blank rows and the template's unfilled "1 | Winner" rows.
        if (!name && !roll && !team) return;
        const where = `${winnersSheet.sheet} row ${index + i + 2}`;
        const position = parsePlace(rawPlace);
        if (!name) {
          out.errors.push(`${where}: name is missing.`);
          return;
        }
        if (!position) {
          out.errors.push(
            `${where}: place must be 1, 2, 3… (got "${text(rawPlace)}").`
          );
          return;
        }
        const student = readStudent(row, cRoll, cols, where, out.errors, on);
        if (!student) return;
        out.winners.push({
          ...student,
          position,
          prize: prize ? prize.slice(0, 80) : null,
          name: name.slice(0, 120),
          team_name: team ? team.slice(0, 120) : null,
        });
      });
    }
  }

  // Same roll number twice in the attendance sheet.
  const seen = new Set<string>();
  for (const a of out.attendees) {
    if (!a.roll_no) continue;
    if (seen.has(a.roll_no)) {
      out.errors.push(
        `Attendance: roll number ${a.roll_no} appears more than once.`
      );
    }
    seen.add(a.roll_no);
  }

  if (!out.attendees.length && !out.winners.length && !out.errors.length) {
    out.errors.push("The file has no names in it.");
  }
  return out;
}

export async function readResultsFile(file: File): Promise<ParsedWorkbook> {
  const { default: readXlsxFile } = await import("read-excel-file/browser");
  const sheets = await readXlsxFile(file);
  return parseResultSheets(sheets as SheetRows[]);
}

// ── Writing ────────────────────────────────────────────────────────────────

const WINNER_WIDTHS = [
  { width: 8 },
  { width: 18 },
  { width: 28 },
  { width: 14 },
  { width: 12 },
  { width: 6 },
  { width: 8 },
  { width: 22 },
];

const header = (titles: string[]): WriteRow =>
  titles.map((value) => ({ value, ...HEAD }));

const fileSafe = (s: string) =>
  s
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase() || "event";

/**
 * Blank template for a club, with confirmed registrations already listed on
 * the Attendance sheet so the club only adds roll numbers and deletes
 * no-shows.
 */
export async function downloadResultsTemplate(
  eventName: string,
  registered: { name: string; email: string }[]
) {
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  // College emails carry the roll number; branch and year follow from it.
  const attendance: WriteRow[] = [
    header(["Name", "Roll No", "Email", "Branch", "Year", "Section"]),
    ...registered.map((r) => {
      const roll = rollFromEmail(r.email);
      const info = roll ? parseRoll(roll) : null;
      return [
        r.name,
        roll ?? "",
        r.email,
        info?.branch ?? "",
        info?.yearOfStudy ?? "",
        "",
      ] as WriteRow;
    }),
  ];
  const winners: WriteRow[] = [
    header([
      "Place",
      "Prize",
      "Name",
      "Roll No",
      "Branch",
      "Year",
      "Section",
      "Team",
    ]),
    [1, "Winner", "", "", "", "", "", ""],
    [2, "Runner up", "", "", "", "", "", ""],
    [3, "", "", "", "", "", "", ""],
  ];
  const help: WriteRow[] = [
    [{ value: `Results for: ${eventName}`, fontWeight: "bold" }],
    [""],
    ["Attendance sheet: one row per person who came. Name is required."],
    ["Roll No like 24R21A0501. Branch and Year can be left blank: they are"],
    ["filled from the roll number. Year is 1, 2, 3 or 4. Section is A, B, C…"],
    ["Delete rows for people who did not come. Add walk-ins at the bottom."],
    ["Winners sheet: Place is a number (1, 2, 3…). For a team, add one row"],
    ["per member with the same Place and Team name."],
    ["Keep the sheet names and the header row. Then upload this file in"],
    ["your event's Results tab and press Send to admin."],
  ];
  await writeXlsxFile([
    {
      sheet: ATTENDANCE_SHEET,
      data: attendance,
      columns: [
        { width: 28 },
        { width: 14 },
        { width: 30 },
        { width: 12 },
        { width: 6 },
        { width: 8 },
      ],
      stickyRowsCount: 1,
    },
    {
      sheet: WINNERS_SHEET,
      data: winners,
      columns: WINNER_WIDTHS,
      stickyRowsCount: 1,
    },
    { sheet: "How to fill", data: help, columns: [{ width: 80 }] },
  ]).toFile(`${fileSafe(eventName)}-results-template.xlsx`);
}

/** What the admin downloads for an event: same two sheets, filled. */
export async function downloadResults(
  eventName: string,
  attendees: (ParsedAttendee & { participant_id?: string | null })[],
  winners: ParsedWinner[]
) {
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  await writeXlsxFile([
    {
      sheet: ATTENDANCE_SHEET,
      data: [
        header([
          "Name",
          "Roll No",
          "Email",
          "Branch",
          "Year",
          "Section",
          "Source",
        ]),
        ...attendees.map(
          (a) =>
            [
              a.name,
              a.roll_no ?? "",
              a.email ?? "",
              a.branch ?? "",
              a.year_of_study ?? "",
              a.section ?? "",
              a.participant_id ? "Registered" : "Walk-in",
            ] as WriteRow
        ),
      ],
      columns: [
        { width: 28 },
        { width: 14 },
        { width: 30 },
        { width: 12 },
        { width: 6 },
        { width: 8 },
        { width: 12 },
      ],
      stickyRowsCount: 1,
    },
    {
      sheet: WINNERS_SHEET,
      data: [
        header([
          "Place",
          "Prize",
          "Name",
          "Roll No",
          "Branch",
          "Year",
          "Section",
          "Team",
        ]),
        ...winners.map(
          (w) =>
            [
              w.position,
              w.prize ?? "",
              w.name,
              w.roll_no ?? "",
              w.branch ?? "",
              w.year_of_study ?? "",
              w.section ?? "",
              w.team_name ?? "",
            ] as WriteRow
        ),
      ],
      columns: WINNER_WIDTHS,
      stickyRowsCount: 1,
    },
  ]).toFile(`${fileSafe(eventName)}-results.xlsx`);
}
