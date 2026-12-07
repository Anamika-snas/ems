/**
 * @vitest-environment node
 *
 * tests/results-workbook.test.ts
 *
 * The club results Excel sheet: parsing rules, and a real round trip
 * (write an .xlsx with the same layout as the template, read it back).
 */

import { describe, it, expect } from "vitest";
import writeXlsxFile from "write-excel-file/node";
import readXlsxFile from "read-excel-file/node";
import {
  parsePlace,
  parseResultSheets,
  parseYear,
  type SheetRows,
} from "@/lib/excel/results-workbook";

describe("parsePlace", () => {
  it("reads numbers and words", () => {
    expect(parsePlace(1)).toBe(1);
    expect(parsePlace("2nd")).toBe(2);
    expect(parsePlace("First")).toBe(1);
    expect(parsePlace("Runner up")).toBe(2);
    expect(parsePlace("")).toBeNull();
    expect(parsePlace("abc")).toBeNull();
    expect(parsePlace(99)).toBeNull();
  });
});

describe("parseResultSheets", () => {
  const sheets: SheetRows[] = [
    {
      sheet: "Attendance",
      data: [
        ["Name", "Roll No", "Email"],
        ["Asha Rao", "24r21a0501", "ASHA@mlrit.ac.in"],
        [null, null, null],
        ["Walk In", null, null],
        [null, "24R21A0599", null],
        ["Bad Mail", null, "not-an-email"],
      ],
    },
    {
      sheet: "Winners",
      data: [
        ["Place", "Prize", "Name", "Roll No", "Team"],
        [1, "Winner", "Asha Rao", "24r21a0501", "Byte Squad"],
        [2, "Runner up", "", "", ""],
        ["x", "", "Someone", "", ""],
      ],
    },
    { sheet: "How to fill", data: [["Results for: Demo"]] },
  ];

  it("normalises rows and reports exact problems", () => {
    const r = parseResultSheets(sheets);
    expect(r.attendees).toMatchObject([
      { name: "Asha Rao", roll_no: "24R21A0501", email: "asha@mlrit.ac.in" },
      { name: "Walk In", roll_no: null, email: null },
    ]);
    expect(r.hasWinnersSheet).toBe(true);
    expect(r.winners).toMatchObject([
      {
        position: 1,
        prize: "Winner",
        name: "Asha Rao",
        roll_no: "24R21A0501",
        team_name: "Byte Squad",
      },
    ]);
    // Unfilled template row (2 | Runner up) is skipped, not an error.
    expect(r.errors).toEqual([
      "Attendance row 5: name is missing.",
      'Attendance row 6: "not-an-email" is not a valid email.',
      'Winners row 4: place must be 1, 2, 3… (got "x").',
    ]);
  });

  it("treats a single plain sheet as attendance and allows renamed headers", () => {
    const r = parseResultSheets([
      {
        sheet: "Sheet1",
        data: [
          ["Event attendance"],
          ["Student Name", "Roll number"],
          ["Ravi", "24R21A0510"],
        ],
      },
    ]);
    expect(r.attendees).toMatchObject([
      { name: "Ravi", roll_no: "24R21A0510", email: null },
    ]);
    expect(r.hasWinnersSheet).toBe(false);
    expect(r.errors).toEqual([]);
  });

  it("flags duplicate roll numbers", () => {
    const r = parseResultSheets([
      {
        sheet: "Attendance",
        data: [
          ["Name", "Roll No"],
          ["A", "24R21A0501"],
          ["B", "24r21a0501"],
        ],
      },
    ]);
    expect(r.errors).toContain(
      "Attendance: roll number 24R21A0501 appears more than once."
    );
  });

  it("checks roll numbers and reads branch, year and section", () => {
    const dec2026 = new Date(2026, 11, 7);
    const r = parseResultSheets(
      [
        {
          sheet: "Attendance",
          data: [
            ["Name", "Roll No", "Email", "Branch", "Year", "Section"],
            ["Asha", "24R21A0501", null, "cse", "III", "a"],
            ["Typo", "24R21A051", null, null, null, null],
            ["Bad Year", "24R21A0502", null, null, "5", null],
            ["From Mail", null, "24r21a0466@mlrit.ac.in", null, null, null],
          ],
        },
      ],
      dec2026
    );
    expect(r.attendees).toEqual([
      {
        name: "Asha",
        roll_no: "24R21A0501",
        email: null,
        branch: "CSE",
        year_of_study: 3,
        section: "A",
      },
      {
        name: "From Mail",
        roll_no: "24R21A0466",
        email: "24r21a0466@mlrit.ac.in",
        branch: null,
        year_of_study: null,
        section: null,
      },
    ]);
    expect(r.errors).toEqual([
      'Attendance row 3: "24R21A051" is not a valid roll number (like 24R21A0501).',
      'Attendance row 4: year must be 1, 2, 3 or 4 (got "5").',
    ]);
  });
});

describe("parseYear", () => {
  it("reads numbers and roman numerals", () => {
    expect(parseYear(2)).toBe(2);
    expect(parseYear("IV")).toBe(4);
    expect(parseYear("3rd year")).toBe(3);
    expect(parseYear("")).toBeNull();
    expect(parseYear("7")).toBeNaN();
  });
});

describe("xlsx round trip", () => {
  it("reads back a workbook written in the template layout", async () => {
    const head = (t: string[]) =>
      t.map((value) => ({ value, fontWeight: "bold" as const }));
    const buf = await writeXlsxFile([
      {
        sheet: "Attendance",
        data: [
          head(["Name", "Roll No", "Email"]),
          ["Asha Rao", "24R21A0501", ""],
        ],
        stickyRowsCount: 1,
      },
      {
        sheet: "Winners",
        data: [
          head(["Place", "Prize", "Name", "Roll No", "Team"]),
          [1, "Winner", "Asha Rao", "24R21A0501", ""],
        ],
      },
    ]).toBuffer();
    const sheets = (await readXlsxFile(buf)) as SheetRows[];
    const r = parseResultSheets(sheets);
    expect(r.errors).toEqual([]);
    expect(r.attendees).toMatchObject([
      { name: "Asha Rao", roll_no: "24R21A0501", email: null },
    ]);
    expect(r.winners[0]).toMatchObject({ position: 1, name: "Asha Rao" });
  });
});
