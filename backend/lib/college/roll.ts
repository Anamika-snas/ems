/**
 * lib/college/roll.ts
 *
 * MLRIT / JNTUH hall-ticket (roll) numbers, e.g. 24R21A0501:
 *
 *   24   admission year (2024)
 *   R2   college code (MLRIT)
 *   1    entry: 1 = regular, 5 = lateral entry (joins in 2nd year)
 *   A    course: A = B.Tech
 *   05   branch code (05 = CSE)
 *   01   serial, digits or letters (01 … 99, A0 … ZZ)
 *
 * Used to check rolls typed into attendance / winners, and to fill in branch
 * and year of study automatically. Branch codes are the JNTUH ones; extend
 * BRANCHES if the college runs a programme not listed here.
 */

export const COLLEGE_EMAIL_DOMAIN = "mlrit.ac.in";
export const COLLEGE_CODE = "R2";

const ROLL_RE = /^(\d{2})([A-Z0-9]{2})([15])([A-Z])(\d{2})([A-Z0-9]{2})$/;

/** JNTUH B.Tech branch codes → short name used in reports. */
export const BRANCHES: Record<string, string> = {
  "01": "CIVIL",
  "02": "EEE",
  "03": "MECH",
  "04": "ECE",
  "05": "CSE",
  "12": "IT",
  "21": "AERO",
  "62": "CSE (CS)",
  "66": "CSE (AI&ML)",
  "67": "CSE (DS)",
  "69": "CSE (IoT)",
};

/** Branch choices offered in forms (short names, plus "Other"). */
export const BRANCH_OPTIONS = [...new Set(Object.values(BRANCHES))];

export type RollInfo = {
  roll: string;
  admissionYear: number;
  collegeCode: string;
  lateral: boolean;
  courseCode: string;
  branchCode: string;
  /** Short branch name, or null when the code is not in BRANCHES. */
  branch: string | null;
  /** 1–4 while studying; null once graduated or not yet started. */
  yearOfStudy: number | null;
  /** True when the student has finished the 4-year course. */
  alumni: boolean;
  /** Roll is well-formed but from another college. */
  otherCollege: boolean;
};

/** Upper-cases and strips spaces/dashes people type in by mistake. */
export function normalizeRoll(raw: string) {
  return raw.toUpperCase().replace(/[\s-]/g, "");
}

/**
 * The academic year a date falls in, by its starting calendar year.
 * Classes start in July: 7 Dec 2026 → 2026 (2026–27), 3 Mar 2027 → 2026.
 */
export function academicYearStart(date = new Date()) {
  return date.getMonth() >= 6 ? date.getFullYear() : date.getFullYear() - 1;
}

/** "2026-27" for the academic year that starts in 2026. */
export function academicYearLabel(start: number) {
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}

/** Parses a roll number; null when it does not have the right shape. */
export function parseRoll(raw: string, on = new Date()): RollInfo | null {
  const roll = normalizeRoll(raw);
  const m = ROLL_RE.exec(roll);
  if (!m) return null;
  const [, yy, college, entry, course, branchCode] = m;
  const admissionYear = 2000 + Number(yy);
  const lateral = entry === "5";
  // Lateral entry students join straight into 2nd year.
  const year = academicYearStart(on) - admissionYear + 1 + (lateral ? 1 : 0);
  return {
    roll,
    admissionYear,
    collegeCode: college,
    lateral,
    courseCode: course,
    branchCode,
    branch: BRANCHES[branchCode] ?? null,
    yearOfStudy: year >= 1 && year <= 4 ? year : null,
    alumni: year > 4,
    otherCollege: college !== COLLEGE_CODE,
  };
}

/**
 * Problem with a roll number, as a short sentence, or null when it is fine.
 * Other colleges' rolls are allowed (inter-college events) but noted.
 */
export function rollProblem(raw: string, on = new Date()): string | null {
  const info = parseRoll(raw, on);
  if (!info) {
    return `"${raw}" is not a valid roll number (like 24R21A0501).`;
  }
  if (info.admissionYear > on.getFullYear()) {
    return `${info.roll}: admission year ${info.admissionYear} is in the future.`;
  }
  return null;
}

/** Roll number from a college email (24r21a0501@mlrit.ac.in), else null. */
export function rollFromEmail(email: string | null | undefined) {
  if (!email) return null;
  const [local, domain] = email.toLowerCase().split("@");
  if (domain !== COLLEGE_EMAIL_DOMAIN || !local) return null;
  return parseRoll(local) ? normalizeRoll(local) : null;
}

/** Email for a sign-in box: a bare roll number becomes its college email. */
export function emailFromLogin(raw: string) {
  const typed = raw.trim().toLowerCase();
  return !typed.includes("@") && parseRoll(typed)
    ? `${normalizeRoll(typed).toLowerCase()}@${COLLEGE_EMAIL_DOMAIN}`
    : typed;
}

export function isCollegeEmail(email: string) {
  return email.trim().toLowerCase().endsWith(`@${COLLEGE_EMAIL_DOMAIN}`);
}

/**
 * Branch and year to store for a person: what was typed wins, otherwise
 * what the roll number says.
 */
export function studentDetails(
  input: {
    roll_no?: string | null;
    branch?: string | null;
    year_of_study?: number | null;
  },
  on = new Date()
) {
  const info = input.roll_no ? parseRoll(input.roll_no, on) : null;
  return {
    branch: input.branch?.trim() || info?.branch || null,
    year_of_study: input.year_of_study ?? info?.yearOfStudy ?? null,
  };
}
