/**
 * lib/events/live-stats.ts
 *
 * Numbers for the live event dashboard, computed only from the event's
 * registration and attendance rows (no estimates).
 */

import { rollFromEmail, studentDetails } from "@/lib/college/roll";

export type LiveRegistration = {
  id: string;
  name: string;
  email: string;
  pass_type: string | null;
  registration_status: string;
  registration_date: string;
  roll_no?: string | null;
  branch?: string | null;
  department?: string | null;
  year_of_study?: number | null;
};

export type LiveAttendance = {
  id: string;
  participant_id: string | null;
  name: string;
  roll_no: string | null;
  email: string | null;
  branch?: string | null;
  year_of_study?: number | null;
  created_at: string;
  method?: string | null;
};

export type Participant = {
  id: string;
  name: string;
  email: string;
  roll_no: string | null;
  department: string | null;
  year: number | null;
  status: "confirmed" | "pending" | "waitlist" | "rejected";
  registered_at: string;
  checked_in_at: string | null;
  method: string | null;
  attendance_id: string | null;
};

export type LiveStats = {
  total: number;
  confirmed: number;
  pending: number;
  waitlist: number;
  rejected: number;
  /** Everyone on the attendance list (walk-ins included). */
  checkedIn: number;
  /** Confirmed registrations that checked in. */
  confirmedCheckedIn: number;
  walkIns: number;
  capacity: number | null;
  seatsLeft: number | null;
  /** checked-in confirmed ÷ confirmed, 0–100, null with no confirmed. */
  attendanceRate: number | null;
  /** taken seats ÷ capacity, 0–100, null when unlimited. */
  fillRate: number | null;
};

export function statusOf(
  r: Pick<LiveRegistration, "pass_type" | "registration_status">
): Participant["status"] {
  if (r.registration_status === "rejected") return "rejected";
  if (r.pass_type === "waitlist") return "waitlist";
  if (r.registration_status === "approved") return "confirmed";
  return "pending";
}

/** Registrations joined with attendance, with branch and year filled in. */
export function participants(
  regs: LiveRegistration[],
  att: LiveAttendance[],
  on = new Date()
): Participant[] {
  const byReg = new Map<string, LiveAttendance>();
  const byEmail = new Map<string, LiveAttendance>();
  for (const a of att) {
    if (a.participant_id) byReg.set(a.participant_id, a);
    if (a.email) byEmail.set(a.email.toLowerCase(), a);
  }
  return regs.map((r) => {
    const roll = r.roll_no || rollFromEmail(r.email);
    const d = studentDetails(
      {
        roll_no: roll,
        branch: r.branch || r.department,
        year_of_study: r.year_of_study,
      },
      on
    );
    const a = byReg.get(r.id) ?? byEmail.get(r.email.toLowerCase()) ?? null;
    return {
      id: r.id,
      name: r.name,
      email: r.email,
      roll_no: roll ?? null,
      department: d.branch,
      year: d.year_of_study,
      status: statusOf(r),
      registered_at: r.registration_date,
      checked_in_at: a?.created_at ?? null,
      method: a?.method ?? null,
      attendance_id: a?.id ?? null,
    };
  });
}

export function liveStats(
  people: Participant[],
  attendanceCount: number,
  capacity: number | null
): LiveStats {
  const count = (s: Participant["status"]) =>
    people.filter((p) => p.status === s).length;
  const confirmed = count("confirmed");
  const pending = count("pending");
  const waitlist = count("waitlist");
  const confirmedCheckedIn = people.filter(
    (p) => p.status === "confirmed" && p.checked_in_at
  ).length;
  const linked = people.filter((p) => p.checked_in_at).length;
  // Seats are held by everyone not on the waitlist (as registration counts).
  const taken = people.filter((p) => p.status !== "waitlist").length;
  const cap = capacity && capacity > 0 ? capacity : null;
  return {
    total: people.length,
    confirmed,
    pending,
    waitlist,
    rejected: count("rejected"),
    checkedIn: attendanceCount,
    confirmedCheckedIn,
    walkIns: Math.max(attendanceCount - linked, 0),
    capacity: cap,
    seatsLeft: cap == null ? null : Math.max(cap - taken, 0),
    attendanceRate: confirmed
      ? Math.round((confirmedCheckedIn / confirmed) * 100)
      : null,
    fillRate:
      cap == null ? null : Math.min(100, Math.round((taken / cap) * 100)),
  };
}

/** Registrations per day (IST) and the running total. */
export function growth(people: Participant[]) {
  const day = (iso: string) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(
      new Date(iso)
    );
  const counts = new Map<string, number>();
  for (const p of people) {
    if (!p.registered_at) continue;
    const d = day(p.registered_at);
    counts.set(d, (counts.get(d) ?? 0) + 1);
  }
  let total = 0;
  return [...counts.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, count]) => ({ date, count, total: (total += count) }));
}

/** Registered vs checked-in, per department or per year. */
export function breakdown(people: Participant[], key: "department" | "year") {
  const m = new Map<
    string,
    { label: string; registered: number; attended: number }
  >();
  for (const p of people) {
    if (p.status === "rejected") continue;
    const v = p[key];
    const label =
      v == null || v === ""
        ? "Unknown"
        : key === "year"
          ? `Year ${v}`
          : String(v);
    const row = m.get(label) ?? { label, registered: 0, attended: 0 };
    row.registered++;
    if (p.checked_in_at) row.attended++;
    m.set(label, row);
  }
  return [...m.values()].sort(
    (a, b) =>
      (a.label === "Unknown" ? 1 : 0) - (b.label === "Unknown" ? 1 : 0) ||
      (key === "year"
        ? a.label.localeCompare(b.label)
        : b.registered - a.registered)
  );
}
