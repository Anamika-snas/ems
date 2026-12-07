/**
 * lib/events/registration-rules.ts
 *
 * Can this student register for this event right now? Checked on the server
 * before a registration is saved, and shown on the event page.
 *
 *   - the event is live and its registration window is open
 *   - there is room (max_participants)
 *   - the student's year and branch are eligible (from the college roll
 *     number, which comes from their @mlrit.ac.in email)
 */

import { eventStage, type LifecycleEvent } from "@/lib/events/lifecycle";
import { parseRoll, rollFromEmail } from "@/lib/college/roll";

export type RuleEvent = LifecycleEvent & {
  max_participants?: number | null;
  eligible_years?: number[] | null;
  eligible_branches?: string[] | null;
  target_department_ids?: string[] | null;
};

/** role: the caller's account role; only students may register. */
export type Student = {
  email: string;
  role?: string;
  /** Department from the roll number (departments.branch_codes). */
  departmentId?: string | null;
};

export type RegistrationCheck =
  { ok: true } | { ok: false; reason: string; code: RegistrationBlock };

export type RegistrationBlock =
  | "not_open_yet"
  | "closed"
  | "not_live"
  | "full"
  | "year"
  | "branch"
  | "no_roll"
  | "not_student"
  | "department";

const no = (code: RegistrationBlock, reason: string): RegistrationCheck => ({
  ok: false,
  code,
  reason,
});

/** "1st and 2nd years", "3rd years". */
function yearsText(years: number[]) {
  const ord = (n: number) => ["1st", "2nd", "3rd", "4th"][n - 1] ?? `${n}th`;
  const parts = [...years].sort().map(ord);
  const list =
    parts.length > 1
      ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`
      : parts[0];
  return `${list} years`;
}

export function checkRegistration(
  event: RuleEvent,
  student: Student | null,
  registeredCount: number,
  now = new Date()
): RegistrationCheck {
  if (student?.role && student.role !== "student") {
    return no(
      "not_student",
      "Only students can register. Sign in with a student account."
    );
  }
  const stage = eventStage(event, now);
  if (stage === "published") {
    return no("not_open_yet", "Registration hasn't opened yet.");
  }
  if (
    stage === "registration_closed" ||
    stage === "ongoing" ||
    stage === "completed" ||
    stage === "results_published"
  ) {
    return no("closed", "Registration is closed.");
  }
  if (stage !== "registration_open") {
    return no("not_live", "This event isn't open for registration.");
  }

  if (event.max_participants && registeredCount >= event.max_participants) {
    return no("full", "This event is full.");
  }

  const years = event.eligible_years ?? [];
  const branches = event.eligible_branches ?? [];
  const depts = event.target_department_ids ?? [];
  if (!years.length && !branches.length && !depts.length) return { ok: true };

  const roll = student ? rollFromEmail(student.email) : null;
  const info = roll ? parseRoll(roll, now) : null;
  if (!info) {
    return no(
      "no_roll",
      "This event is only for some years or branches. Sign in with your college email (roll number) to register."
    );
  }
  if (
    years.length &&
    (!info.yearOfStudy || !years.includes(info.yearOfStudy))
  ) {
    return no("year", `Only for ${yearsText(years)}.`);
  }
  if (branches.length && (!info.branch || !branches.includes(info.branch))) {
    return no("branch", `Only for ${branches.join(", ")} students.`);
  }
  if (
    depts.length &&
    student?.departmentId !== undefined &&
    (!student.departmentId || !depts.includes(student.departmentId))
  ) {
    return no("department", "Only for students of the listed departments.");
  }
  return { ok: true };
}
