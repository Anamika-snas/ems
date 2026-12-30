/**
 * tests/college-roll.test.ts
 *
 * MLRIT / JNTUH roll numbers: format, branch, year of study, lateral entry.
 */

import { describe, it, expect } from "vitest";
import {
  academicYearLabel,
  academicYearStart,
  isCollegeEmail,
  parseRoll,
  rollFromEmail,
  rollProblem,
  studentDetails,
  emailFromLogin,
} from "@/lib/college/roll";

const dec2026 = new Date(2026, 11, 7);
const mar2027 = new Date(2027, 2, 3);

describe("academic year", () => {
  it("starts in July", () => {
    expect(academicYearStart(dec2026)).toBe(2026);
    expect(academicYearStart(mar2027)).toBe(2026);
    expect(academicYearStart(new Date(2027, 6, 1))).toBe(2027);
    expect(academicYearLabel(2026)).toBe("2026-27");
    expect(academicYearLabel(2099)).toBe("2099-00");
  });
});

describe("parseRoll", () => {
  it("reads a regular CSE roll and its year of study", () => {
    const r = parseRoll("24r21a0501", dec2026)!;
    expect(r).toMatchObject({
      roll: "24R21A0501",
      admissionYear: 2024,
      lateral: false,
      branch: "CSE",
      yearOfStudy: 3,
      otherCollege: false,
      alumni: false,
    });
  });

  it("accepts letter serials, spaces and dashes", () => {
    expect(parseRoll("24 R21A-05B7", dec2026)?.roll).toBe("24R21A05B7");
  });

  it("puts lateral entry a year ahead", () => {
    expect(parseRoll("25R25A0401", dec2026)?.yearOfStudy).toBe(3);
    expect(parseRoll("25R21A0401", dec2026)?.yearOfStudy).toBe(2);
  });

  it("marks graduates and unknown branches", () => {
    const old = parseRoll("20R21A0501", dec2026)!;
    expect(old.alumni).toBe(true);
    expect(old.yearOfStudy).toBeNull();
    expect(parseRoll("24R21A9901", dec2026)?.branch).toBeNull();
  });

  it("notes other colleges", () => {
    expect(parseRoll("24B81A0501", dec2026)?.otherCollege).toBe(true);
  });

  it("rejects bad shapes", () => {
    for (const bad of ["", "12345", "24R21A051", "24R23A0501", "AB R21A0501"]) {
      expect(parseRoll(bad, dec2026)).toBeNull();
    }
  });
});

describe("rollProblem", () => {
  it("explains what is wrong", () => {
    expect(rollProblem("24R21A0501", dec2026)).toBeNull();
    expect(rollProblem("hello", dec2026)).toMatch(/not a valid roll number/);
    expect(rollProblem("28R21A0501", dec2026)).toMatch(/future/);
  });
});

describe("college email", () => {
  it("takes the roll from a college email", () => {
    expect(rollFromEmail("24r21a0501@mlrit.ac.in")).toBe("24R21A0501");
    expect(rollFromEmail("principal@mlrit.ac.in")).toBeNull();
    expect(rollFromEmail("24r21a0501@gmail.com")).toBeNull();
    expect(isCollegeEmail(" X@MLRIT.ac.in ")).toBe(true);
    expect(isCollegeEmail("x@gmail.com")).toBe(false);
  });
});

describe("studentDetails", () => {
  it("fills branch and year from the roll unless typed", () => {
    expect(studentDetails({ roll_no: "24R21A0401" }, dec2026)).toEqual({
      branch: "ECE",
      year_of_study: 3,
    });
    expect(
      studentDetails(
        { roll_no: "24R21A0401", branch: "EEE", year_of_study: 2 },
        dec2026
      )
    ).toEqual({ branch: "EEE", year_of_study: 2 });
    expect(studentDetails({}, dec2026)).toEqual({
      branch: null,
      year_of_study: null,
    });
  });
});

describe("emailFromLogin", () => {
  it("turns a bare roll number into the college email", () => {
    expect(emailFromLogin(" 24R21A0501 ")).toBe("24r21a0501@mlrit.ac.in");
    expect(emailFromLogin("24r21a67d2")).toBe("24r21a67d2@mlrit.ac.in");
  });
  it("leaves emails and other text alone", () => {
    expect(emailFromLogin("Club@Example.com ")).toBe("club@example.com");
    expect(emailFromLogin("someone")).toBe("someone");
  });
});
