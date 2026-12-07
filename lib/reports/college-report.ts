/**
 * lib/reports/college-report.ts
 *
 * The admin's college report for a period (semester or academic year):
 * events held, registrations, attendance and winners, broken down by branch,
 * year of study and club. Pure functions, so the numbers are easy to test;
 * the API route only loads rows and calls buildReport().
 *
 * Periods follow the college calendar: the academic year runs July → June,
 * the odd semester July → December, the even semester January → June.
 */

import {
  academicYearLabel,
  academicYearStart,
  parseRoll,
  rollFromEmail,
} from "@/lib/college/roll";

// ── Periods ────────────────────────────────────────────────────────────────

export type Period = {
  key: string;
  label: string;
  /** Inclusive, YYYY-MM-DD. */
  from: string;
  /** Inclusive, YYYY-MM-DD. */
  to: string;
};

/** Presets for the report picker: this and last academic year, by semester. */
export function reportPeriods(now = new Date()): Period[] {
  const out: Period[] = [];
  const start = academicYearStart(now);
  for (const y of [start, start - 1]) {
    const ay = academicYearLabel(y);
    out.push(
      {
        key: `ay-${y}`,
        label: `Academic year ${ay}`,
        from: `${y}-07-01`,
        to: `${y + 1}-06-30`,
      },
      {
        key: `odd-${y}`,
        label: `Odd semester ${ay} (Jul–Dec)`,
        from: `${y}-07-01`,
        to: `${y}-12-31`,
      },
      {
        key: `even-${y}`,
        label: `Even semester ${ay} (Jan–Jun)`,
        from: `${y + 1}-01-01`,
        to: `${y + 1}-06-30`,
      }
    );
  }
  return out;
}

// ── Input rows (as loaded from the database) ───────────────────────────────

export type ReportEvent = {
  id: string;
  name: string;
  club_name: string | null;
  start_datetime: string | null;
  venue: string | null;
  hosted?: string | null;
};
export type ReportRegistration = {
  event_id: string;
  email: string | null;
  registration_status: string | null;
  pass_type: string | null;
};
export type ReportAttendee = {
  event_id: string;
  roll_no: string | null;
  email: string | null;
  branch: string | null;
  year_of_study: number | null;
};
export type ReportWinner = {
  event_id: string;
  position: number;
  prize: string | null;
  name: string;
  roll_no: string | null;
  team_name: string | null;
  branch: string | null;
  year_of_study: number | null;
  section: string | null;
};

// ── Output ─────────────────────────────────────────────────────────────────

export type EventLine = {
  id: string;
  name: string;
  club: string;
  date: string | null;
  venue: string | null;
  registrations: number;
  attended: number;
  winners: number;
};
export type BranchLine = {
  branch: string;
  registrations: number;
  attendance: number;
  students: number;
  winners: number;
};
export type YearLine = {
  year: string;
  attendance: number;
  students: number;
  winners: number;
};
export type ClubLine = {
  club: string;
  events: number;
  attendance: number;
  winners: number;
};
export type WinnerLine = ReportWinner & {
  event: string;
  date: string | null;
  club: string;
};

export type CollegeReport = {
  summary: {
    events: number;
    clubs: number;
    registrations: number;
    attendance: number;
    /** Different people who attended at least one event. */
    students: number;
    winners: number;
  };
  events: EventLine[];
  byBranch: BranchLine[];
  byYear: YearLine[];
  byClub: ClubLine[];
  winners: WinnerLine[];
};

export const UNKNOWN = "Not given";
const INSTITUTION = "Institution";

/** Branch for a person: stored value, else from the roll or college email. */
function branchOf(p: {
  branch?: string | null;
  roll_no?: string | null;
  email?: string | null;
}) {
  if (p.branch) return p.branch;
  const roll = p.roll_no || rollFromEmail(p.email);
  return (roll && parseRoll(roll)?.branch) || UNKNOWN;
}

/** One key per person: roll number, else email. Null when neither. */
function personKey(p: { roll_no?: string | null; email?: string | null }) {
  return p.roll_no?.toUpperCase() || p.email?.toLowerCase() || null;
}

function bump<K>(map: Map<K, number>, key: K, by = 1) {
  map.set(key, (map.get(key) ?? 0) + by);
}

export function buildReport(input: {
  events: ReportEvent[];
  registrations: ReportRegistration[];
  attendance: ReportAttendee[];
  winners: ReportWinner[];
}): CollegeReport {
  const eventById = new Map(input.events.map((e) => [e.id, e]));
  const clubOf = (id: string) => eventById.get(id)?.club_name || INSTITUTION;

  // Registrations that count: not rejected, not on the waitlist.
  const regs = input.registrations.filter(
    (r) =>
      eventById.has(r.event_id) &&
      r.registration_status !== "rejected" &&
      r.pass_type !== "waitlist"
  );
  const attendance = input.attendance.filter((a) => eventById.has(a.event_id));
  const winners = input.winners.filter((w) => eventById.has(w.event_id));

  const regCount = new Map<string, number>();
  const attCount = new Map<string, number>();
  const winCount = new Map<string, number>();
  regs.forEach((r) => bump(regCount, r.event_id));
  attendance.forEach((a) => bump(attCount, a.event_id));
  winners.forEach((w) => bump(winCount, w.event_id));

  // By branch.
  const branches = new Map<string, BranchLine>();
  const branchLine = (b: string) => {
    let line = branches.get(b);
    if (!line) {
      line = {
        branch: b,
        registrations: 0,
        attendance: 0,
        students: 0,
        winners: 0,
      };
      branches.set(b, line);
    }
    return line;
  };
  const branchPeople = new Map<string, Set<string>>();
  regs.forEach((r) => branchLine(branchOf(r)).registrations++);
  for (const a of attendance) {
    const b = branchOf(a);
    branchLine(b).attendance++;
    const key = personKey(a);
    if (key) {
      if (!branchPeople.has(b)) branchPeople.set(b, new Set());
      branchPeople.get(b)!.add(key);
    }
  }
  winners.forEach((w) => branchLine(branchOf(w)).winners++);
  for (const [b, people] of branchPeople) branchLine(b).students = people.size;

  // By year of study.
  const years = new Map<string, YearLine>();
  const yearPeople = new Map<string, Set<string>>();
  const yearLine = (y: string) => {
    let line = years.get(y);
    if (!line) {
      line = { year: y, attendance: 0, students: 0, winners: 0 };
      years.set(y, line);
    }
    return line;
  };
  // Stored year, else worked out from the roll as of the event's date
  // (rows saved before year was stored have none).
  const yearLabel = (p: {
    event_id: string;
    year_of_study: number | null;
    roll_no?: string | null;
    email?: string | null;
  }) => {
    let n = p.year_of_study;
    if (!n) {
      const roll = p.roll_no || rollFromEmail(p.email);
      const start = eventById.get(p.event_id)?.start_datetime;
      n = roll
        ? (parseRoll(roll, start ? new Date(start) : new Date())?.yearOfStudy ??
          null)
        : null;
    }
    return n ? `Year ${n}` : UNKNOWN;
  };
  for (const a of attendance) {
    const y = yearLabel(a);
    yearLine(y).attendance++;
    const key = personKey(a);
    if (key) {
      if (!yearPeople.has(y)) yearPeople.set(y, new Set());
      yearPeople.get(y)!.add(key);
    }
  }
  winners.forEach((w) => yearLine(yearLabel(w)).winners++);
  for (const [y, people] of yearPeople) yearLine(y).students = people.size;

  // By club.
  const clubs = new Map<string, ClubLine>();
  for (const e of input.events) {
    const c = e.club_name || INSTITUTION;
    const line = clubs.get(c) ?? {
      club: c,
      events: 0,
      attendance: 0,
      winners: 0,
    };
    line.events++;
    line.attendance += attCount.get(e.id) ?? 0;
    line.winners += winCount.get(e.id) ?? 0;
    clubs.set(c, line);
  }

  const allPeople = new Set(attendance.map(personKey).filter(Boolean));
  const unknownLast =
    <T>(key: (t: T) => string) =>
    (a: T, b: T) =>
      Number(key(a) === UNKNOWN) - Number(key(b) === UNKNOWN) ||
      key(a).localeCompare(key(b));

  const events: EventLine[] = [...input.events]
    .sort((a, b) =>
      (a.start_datetime ?? "").localeCompare(b.start_datetime ?? "")
    )
    .map((e) => ({
      id: e.id,
      name: e.name,
      club: e.club_name || INSTITUTION,
      date: e.start_datetime,
      venue: e.venue,
      registrations: regCount.get(e.id) ?? 0,
      attended: attCount.get(e.id) ?? 0,
      winners: winCount.get(e.id) ?? 0,
    }));

  return {
    summary: {
      events: input.events.length,
      clubs: new Set(input.events.map((e) => e.club_name).filter(Boolean)).size,
      registrations: regs.length,
      attendance: attendance.length,
      students: allPeople.size,
      winners: winners.length,
    },
    events,
    byBranch: [...branches.values()].sort(
      (a, b) =>
        Number(a.branch === UNKNOWN) - Number(b.branch === UNKNOWN) ||
        b.attendance - a.attendance ||
        a.branch.localeCompare(b.branch)
    ),
    byYear: [...years.values()].sort(unknownLast((y: YearLine) => y.year)),
    byClub: [...clubs.values()].sort(
      (a, b) => b.events - a.events || a.club.localeCompare(b.club)
    ),
    winners: winners
      .map((w) => {
        const e = eventById.get(w.event_id)!;
        return {
          ...w,
          event: e.name,
          date: e.start_datetime,
          club: clubOf(w.event_id),
        };
      })
      .sort(
        (a, b) =>
          (a.date ?? "").localeCompare(b.date ?? "") ||
          a.event.localeCompare(b.event) ||
          a.position - b.position
      ),
  };
}
