/**
 * lib/college/student-profile.ts  (server only)
 *
 * A student's college details for a registration: name, roll number,
 * branch, year, department, section and phone. Roll, branch and year come
 * from the college email, so nobody can type someone else's roll number;
 * the department is the one whose roll codes include the branch code.
 */

import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { parseRoll, rollFromEmail } from "@/lib/college/roll";

export type StudentProfile = {
  email: string;
  name: string;
  roll_no: string | null;
  branch: string | null;
  year_of_study: number | null;
  department_id: string | null;
  department: string | null;
  section: string | null;
  phone: string | null;
};

export async function loadStudentProfile(
  email: string,
  on = new Date()
): Promise<StudentProfile> {
  const roll = rollFromEmail(email);
  const info = roll ? parseRoll(roll, on) : null;
  const [{ data: user }, { data: depts }] = await Promise.all([
    supabaseAdmin.from("users").select("*").ilike("email", email).maybeSingle(),
    info
      ? supabaseAdmin
          .from("departments")
          .select("id, code, branch_codes")
          .contains("branch_codes", [info.branchCode])
      : Promise.resolve({ data: [] as { id: string; code: string }[] }),
  ]);
  const dept = (depts ?? [])[0] as { id: string; code: string } | undefined;
  const u = (user ?? {}) as Record<string, unknown>;
  const name =
    (u.full_name as string) ||
    [u.first_name, u.last_name].filter(Boolean).join(" ") ||
    email.split("@")[0];
  return {
    email: email.toLowerCase(),
    name,
    roll_no: roll,
    branch: info?.branch ?? null,
    year_of_study: info?.yearOfStudy ?? null,
    department_id: dept?.id ?? null,
    department: dept?.code ?? null,
    section: (u.section as string) || null,
    phone: (u.phone_number as string) || null,
  };
}

/** Columns saved on event_participants with each registration. */
export function participantDetails(
  p: StudentProfile,
  typed: { name?: string; section?: string; phone?: string } = {}
) {
  return {
    name: typed.name?.trim() || p.name,
    roll_no: p.roll_no,
    branch: p.branch,
    year_of_study: p.year_of_study,
    department: p.department,
    section: typed.section?.trim().toUpperCase() || p.section,
    phone: typed.phone?.trim() || p.phone,
  };
}

/** Stores the student's details on the registration and their profile. */
export async function saveParticipantDetails(
  eventId: string,
  email: string,
  details: ReturnType<typeof participantDetails>,
  typed?: { section?: string; phone?: string }
) {
  const { error } = await supabaseAdmin
    .from("event_participants")
    .update(details)
    .eq("event_id", eventId)
    .ilike("email", email);
  if (error) logger.warn("[student-profile] details not saved:", error.message);
  // Remember section and phone for next time.
  const profilePatch: Record<string, string> = {};
  if (typed?.section) profilePatch.section = details.section ?? "";
  if (typed?.phone) profilePatch.phone_number = details.phone ?? "";
  if (Object.keys(profilePatch).length) {
    await supabaseAdmin
      .from("users")
      .update(profilePatch)
      .ilike("email", email);
  }
}
