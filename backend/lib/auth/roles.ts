/**
 * lib/auth/roles.ts
 *
 * users.role is "user" for students on the live database, where the column
 * is an enum without a "student" value: naming "student" in a query fails
 * there. So students are found as "not staff".
 */

export const STAFF = ["admin", "club", "faculty"] as const;

/** For .not("role", "in", STAFF_ROLES): every student account. */
export const STAFF_ROLES = `(${STAFF.join(",")})`;

/** Accounts a person may set up themselves: students only. */
export const isStudentRole = (role: string | null | undefined) =>
  !role || role === "user" || role === "student";
