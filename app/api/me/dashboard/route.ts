/**
 * app/api/me/dashboard/route.ts
 *
 * GET → what the student's home shows, all from their own records: their
 *       details, today's and upcoming registered events, registration
 *       deadlines, suggested events, latest certificates, team invitations
 *       and a participation count.
 */

import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireStudent } from "@/lib/auth/require-student";
import { loadStudentProfile } from "@/lib/college/student-profile";
import { loadExploreEvents, type ExploreEvent } from "@/lib/student/explore";
import { mineFilter } from "@/lib/student/records";
import { myClubIds } from "@/lib/student/reminders";
import { suggestEvents } from "@/lib/student/suggest";
import { ok, serverError } from "@/lib/api/response";

export interface StudentDashboard {
  student: {
    name: string;
    roll_no: string | null;
    department: string | null;
    branch: string | null;
    year_of_study: number | null;
  };
  has_interests: boolean;
  today: ExploreEvent[];
  registered: ExploreEvent[];
  upcoming: ExploreEvent[];
  deadlines: ExploreEvent[];
  suggested: ExploreEvent[];
  certificates: {
    id: string;
    kind: string;
    issued_at: string | null;
    event_name: string;
  }[];
  invites: { event_id: string; event_name: string }[];
  /** null = could not be read just now (shown as a dash, never as 0). */
  summary: {
    registered: number | null;
    attended: number | null;
    certificates: number | null;
    clubs: number;
  };
}

const one = (v: unknown) =>
  (Array.isArray(v) ? v[0] : v) as { name: string } | null;
const DAY = 86_400_000;
/** Calendar day in India, so "today" is right on any server. */
const day = (t: number) =>
  new Date(t).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

export async function GET() {
  const guard = await requireStudent();
  if (guard.error) return guard.error;
  const me = guard.student;
  const now = Date.now();

  try {
    const profile = await loadStudentProfile(me.email);
    const [events, user, attendance, regs, certs, clubs, invites] =
      await Promise.all([
        loadExploreEvents({
          email: me.email,
          departmentId: profile.department_id,
        }),
        supabaseAdmin.from("users").select("*").eq("id", me.id).maybeSingle(),
        supabaseAdmin
          .from("event_attendance")
          .select("event_id")
          .or(mineFilter(me.email)),
        supabaseAdmin
          .from("event_participants")
          .select("event_id, registration_status")
          .eq("email", me.email),
        supabaseAdmin
          .from("event_certificates")
          .select("*, events(name)")
          .eq("status", "published")
          .or(mineFilter(me.email, "participant_email"))
          .order("issued_at", { ascending: false }),
        myClubIds(me.id),
        supabaseAdmin
          .from("team_invites")
          .select("event_id, events(name)")
          .eq("invitee_id", me.id)
          .eq("status", "pending"),
      ]);

    for (const [what, r] of Object.entries({
      user,
      attendance,
      regs,
      certs,
      invites,
    }))
      if (r.error) logger.warn(`[me/dashboard] ${what}:`, r.error.message);

    const going = new Set(
      (regs.data ?? [])
        .filter((r) => r.registration_status !== "rejected")
        .map((r) => r.event_id as string)
    );
    const start = (e: ExploreEvent) =>
      e.start_datetime ? Date.parse(e.start_datetime) : 0;
    const end = (e: ExploreEvent) =>
      e.end_datetime ? Date.parse(e.end_datetime) : start(e);
    const ahead = events.filter((e) => end(e) >= now);
    const today = day(now);
    const interests = (user.data?.interests as string[] | undefined) ?? [];
    const valid = (certs.data ?? []).filter((c) => !c.revoked_at);

    // Each event shows once: today, else theirs, else suggested, else coming up.
    const shown = new Set<string>();
    const once = (list: ExploreEvent[], limit: number) => {
      const picked = list.filter((e) => !shown.has(e.id)).slice(0, limit);
      picked.forEach((e) => shown.add(e.id));
      return picked;
    };
    const todays = once(
      ahead.filter((e) => day(start(e)) <= today),
      6
    );
    const registered = once(
      ahead.filter((e) => going.has(e.id)),
      5
    );
    const suggested = once(
      suggestEvents(
        ahead.filter((e) => !shown.has(e.id)),
        {
          interests,
          departmentId: profile.department_id,
          clubIds: clubs,
        }
      ),
      4
    );
    const upcoming = once(
      ahead.filter((e) => day(start(e)) > today),
      5
    );

    const body: StudentDashboard = {
      student: {
        name: profile.name,
        roll_no: profile.roll_no,
        department: profile.department,
        branch: profile.branch,
        year_of_study: profile.year_of_study,
      },
      has_interests: interests.length > 0,
      today: todays,
      registered,
      upcoming,
      deadlines: ahead
        .filter(
          (e) =>
            e.can_register &&
            !e.registered &&
            !!e.closes_at &&
            Date.parse(e.closes_at) < now + 7 * DAY
        )
        .sort((a, b) => Date.parse(a.closes_at!) - Date.parse(b.closes_at!))
        .slice(0, 5),
      suggested,
      certificates: valid.slice(0, 3).map((c) => ({
        id: c.id,
        kind: c.kind,
        issued_at: c.issued_at,
        event_name: one(c.events)?.name ?? "Event",
      })),
      invites: (invites.data ?? []).map((i) => ({
        event_id: i.event_id,
        event_name: one(i.events)?.name ?? "a team event",
      })),
      summary: {
        registered: regs.error ? null : going.size,
        attended: attendance.error
          ? null
          : new Set((attendance.data ?? []).map((a) => a.event_id)).size,
        certificates: certs.error ? null : valid.length,
        clubs: clubs.length,
      },
    };
    return ok(body);
  } catch (e) {
    logger.error("[me/dashboard]", e);
    return serverError("Could not load your dashboard");
  }
}
