/**
 * app/api/oversight/performance/route.ts
 *
 * GET ?semester=odd-2026 → {
 *   semester, previous,
 *   facts:     ClubFacts[] for the semester
 *   prevFacts: ClubFacts[] for the semester before (for comparison)
 *   departments: [{ label, registered, attended }]  who took part, by branch
 *   trend:     [{ month, events, registrations, attended }]  last 12 months
 * }
 * Every number is counted from rows EMS holds; nothing is estimated.
 * Scoring happens on screen so the admin can change the weights.
 * Admin: every club. Faculty: their clubs.
 */

import logger from "@/lib/logger";
import { requireStaff } from "@/lib/auth/require-staff";
import { factsFor } from "@/lib/admin/club-facts";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { readAll, readAllIn } from "@/lib/supabase/read-all";
import { studentDetails, rollFromEmail } from "@/lib/college/roll";
import { semesterOf } from "@/lib/admin/governance";
import { badRequest, ok, serverError } from "@/lib/api/response";

const SEM = /^(odd|even)-\d{4}$/;

function previousOf(key: string) {
  const [half, y] = key.split("-");
  return half === "odd" ? `even-${Number(y) - 1}` : `odd-${y}`;
}

export async function GET(req: Request) {
  const guard = await requireStaff();
  if (guard.error) return guard.error;
  const semester =
    new URL(req.url).searchParams.get("semester") || semesterOf(new Date());
  if (!SEM.test(semester)) return badRequest("Invalid semester");
  const previous = previousOf(semester);

  const [cur, prev] = await Promise.all([
    factsFor(guard.staff, semester),
    factsFor(guard.staff, previous),
  ]);
  if ("error" in cur || "error" in prev) {
    logger.error(
      "[oversight/performance]",
      "error" in cur ? cur.error : (prev as { error: string }).error
    );
    return serverError("Could not build the report");
  }

  // Participation by branch: registrations of the semester's events.
  const departments = new Map<
    string,
    { label: string; registered: number; attended: number }
  >();
  if (cur.eventIds.length) {
    const [{ data: regs }, { data: att }] = await Promise.all([
      readAllIn(cur.eventIds, (part, from, to) =>
        supabaseAdmin
          .from("event_participants")
          .select("id, email, registration_status")
          .in("event_id", part)
          .neq("registration_status", "rejected")
          .order("id")
          .range(from, to)
      ),
      readAllIn(cur.eventIds, (part, from, to) =>
        supabaseAdmin
          .from("event_attendance")
          .select("participant_id")
          .in("event_id", part)
          .order("id")
          .range(from, to)
      ),
    ]);
    const came = new Set((att ?? []).map((a) => a.participant_id as string));
    for (const r of regs ?? []) {
      const roll_no = rollFromEmail(r.email as string);
      const label = studentDetails({ roll_no }).branch || "Not known";
      const v = departments.get(label) ?? { label, registered: 0, attended: 0 };
      v.registered++;
      if (came.has(r.id as string)) v.attended++;
      departments.set(label, v);
    }
  }

  // Twelve-month trend, by event start month (IST).
  const since = new Date(Date.now() - 365 * 864e5).toISOString();
  const until = new Date().toISOString();
  const { data: tEvents } = await readAll((from, to) => {
    let tq = supabaseAdmin
      .from("events")
      .select("id, start_datetime, end_datetime, club_id")
      .eq("status", "approved")
      .gte("start_datetime", since)
      .lte("start_datetime", until);
    if (guard.staff.clubIds) tq = tq.in("club_id", guard.staff.clubIds);
    return tq.order("id").range(from, to);
  });
  const tIds = (tEvents ?? []).map((e) => e.id as string);
  const monthOf = new Map(
    (tEvents ?? []).map((e) => [
      e.id as string,
      new Date(new Date(e.start_datetime as string).getTime() + 5.5 * 3600_000)
        .toISOString()
        .slice(0, 7),
    ])
  );
  const trend = new Map<
    string,
    { month: string; events: number; registrations: number; attended: number }
  >();
  const row = (m: string) => {
    const v = trend.get(m) ?? {
      month: m,
      events: 0,
      registrations: 0,
      attended: 0,
    };
    trend.set(m, v);
    return v;
  };
  for (const m of monthOf.values()) row(m).events++;
  if (tIds.length) {
    const [{ data: r }, { data: a }] = await Promise.all([
      readAllIn(tIds, (part, from, to) =>
        supabaseAdmin
          .from("event_participants")
          .select("event_id, registration_status, pass_type")
          .in("event_id", part)
          .order("id")
          .range(from, to)
      ),
      readAllIn(tIds, (part, from, to) =>
        supabaseAdmin
          .from("event_attendance")
          .select("event_id")
          .in("event_id", part)
          .order("id")
          .range(from, to)
      ),
    ]);
    for (const x of r ?? [])
      if (x.registration_status === "approved" && x.pass_type !== "waitlist")
        row(monthOf.get(x.event_id as string) as string).registrations++;
    for (const x of a ?? [])
      row(monthOf.get(x.event_id as string) as string).attended++;
  }

  return ok({
    semester,
    previous,
    facts: cur.facts,
    prevFacts: prev.facts,
    departments: [...departments.values()].sort(
      (a, b) => b.registered - a.registered
    ),
    trend: [...trend.values()].sort((a, b) => a.month.localeCompare(b.month)),
  });
}
