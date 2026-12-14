import { describe, expect, it } from "vitest";
import { parseCouncilRows } from "@/lib/excel/council-workbook";

describe("parseCouncilRows", () => {
  it("reads student rows with loose headers and skips blanks", () => {
    const { rows, errors } = parseCouncilRows("student", [
      ["Role *", "Name *", "E-mail *", "Discipline", "Year"],
      ["President", "Asha", "ASHA@mlrit.ac.in", "CSE", 3],
      ["", "", "", "", ""],
      ["Secretary", "Ravi", "ravi@mlrit.ac.in", "", ""],
    ]);
    expect(errors).toEqual([]);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      role: "President",
      email: "asha@mlrit.ac.in",
      year: 3,
    });
    expect(rows[1]).toMatchObject({ discipline: null, year: null });
  });

  it("reports bad rows with Excel row numbers and keeps good ones", () => {
    const { rows, errors } = parseCouncilRows("faculty", [
      ["Role", "Name", "Phone", "Email", "Experience (years)"],
      ["Coordinator", "Dr. K", "9999999999", "k@mlrit.ac.in", "x"],
      ["Mentor", "", "1", "bad", ""],
      ["Advisor", "Dr. M", "8888888888", "m@mlrit.ac.in", 12],
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ name: "Dr. M", experience: 12 });
    expect(errors[0]).toMatch(/^Row 2: Experience/);
    expect(errors[1]).toMatch(/^Row 3: Name is empty.*Email is not valid/);
  });

  it("flags missing required columns and duplicate emails", () => {
    expect(
      parseCouncilRows("faculty", [["Role", "Name", "Email"]]).errors
    ).toEqual(['Missing column "Phone".']);
    const dup = parseCouncilRows("student", [
      ["Role", "Name", "Email"],
      ["A", "One", "x@y.in"],
      ["B", "Two", "X@y.in"],
    ]);
    expect(dup.rows).toHaveLength(1);
    expect(dup.errors[0]).toMatch(/twice/);
  });
});
