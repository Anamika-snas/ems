/**
 * app/api/me/activity/route.ts
 *
 * GET → the student's participation record: events attended, competitions,
 *       awards, certificates, clubs, volunteering and leadership. All from
 *       records clubs and the college made, matched to the signed-in
 *       account; nothing here is typed in by the student.
 */

import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireStudent } from "@/lib/auth/require-student";
import { isMissing } from "@/lib/auth/require-staff";
import { loadStudentProfile } from "@/lib/college/student-profile";
import { rollFromEmail } from "@/lib/college/roll";
import { mineFilter } from "@/lib/student/records";
import { ok, serverError } from "@/lib/api/response";

export interface ActivityProfile {
  student: {
    name: string;
    roll_no: string | null;
    email: string;
    department: string | null;
    branch: string | null;
    year_of_study: number | null;
  };
  attended: ActivityEvent[];
  competitions: ActivityEvent[];
  awards: (ActivityEvent & { position: string; prize: string | null })[];
  certificates: {
    id: string;
    serial: string;
    kind: string;
    event: string;
    issued_at: string | null;
  }[];
  clubs: { name: string; role: string; since: string | null }[];
  volunteering: (ActivityEvent & { duty: string })[];
  leadership: { title: string; where: string; date: string | null }[];
}
type ActivityEvent = {
  id: string;
  name: string;
  club: string | null;
  category: string | null;
  date: string | null;
};

const COMPETITIVE = new Set([
  "hackathon",
  "competition",
  "technical_competition",
  "sports",
]);
const LEADS: Record<string, string> = {
  president: "President",
  lead: "Club lead",
  core: "Core team",
};
const one = <T>(v: T | T[] | null | undefined) =>
  (Array.isArray(v) ? v[0] : v) ?? null;

export async function GET() {
  const guard = await requireStudent();
  if (guard.error) return guard.error;
  const me = guard.student;
  const roll = rollFromEmail(me.email);
  const none = { data: [], error: null };

  const [p, att, wins, certs, clubs, vols, led] = await Promise.all([
    loadStudentProfile(me.email),
    supabaseAdmin
      .from("event_attendance")
      .select("event_id")
      .or(mineFilter(me.email))
      .limit(1000),
    roll
      ? supabaseAdmin
          .from("event_winners")
          .select("event_id, position, prize")
          .ilike("roll_no", roll)
      : none,
    supabaseAdmin
      .from("event_certificates")
      .select("*, events(name)")
      .eq("status", "published")
      .or(mineFilter(me.email, "participant_email"))
      .order("issued_at", { ascending: false }),
    supabaseAdmin
      .from("club_members")
      .select("role, joined_at, clubs(name)")
      .eq("user_id", me.id)
      .eq("status", "active"),
    roll
      ? supabaseAdmin
          .from("event_volunteers")
          .select("event_id, duty")
          .eq("roll_no", roll)
      : none,
    supabaseAdmin
      .from("event_teams")
      .select("name, event_id")
      .eq("leader_email", me.email),
  ]);
  // This page is saved as a record, so a part that failed to load fails the
  // page instead of reading as "none". Tables not set up yet are just empty.
  const failed = [att, wins, certs, clubs, vols, led].find(
    (r) => r.error && !isMissing(r.error.code)
  );
  if (failed?.error) {
    logger.error("[me/activity]", failed.error.message);
    return serverError("Could not load your activity");
  }

  const ids = [
    ...new Set(
      [
        ...(att.data ?? []),
        ...(wins.data ?? []),
        ...(vols.data ?? []),
        ...(led.data ?? []),
      ].map((r) => r.event_id as string)
    ),
  ];
  const { data: evs, error: evErr } = ids.length
    ? await supabaseAdmin.from("events").select("*, clubs(name)").in("id", ids)
    : none;
  if (evErr) {
    logger.error("[me/activity] events:", evErr.message);
    return serverError("Could not load your activity");
  }
  const events = new Map(
    (evs ?? []).map((e) => [
      e.id as string,
      {
        raw: e,
        row: {
          id: e.id,
          name: e.name,
          club: one(e.clubs as { name: string } | null)?.name ?? null,
          category: e.category ?? null,
          date: e.start_datetime,
        } as ActivityEvent,
      },
    ])
  );
  const newest = (a: { date: string | null }, b: { date: string | null }) =>
    (b.date ?? "").localeCompare(a.date ?? "");
  const attendedIds = [
    ...new Set((att.data ?? []).map((a) => a.event_id as string)),
  ];
  const attended = attendedIds
    .flatMap((id) => (events.has(id) ? [events.get(id)!.row] : []))
    .sort(newest);

  const body: ActivityProfile = {
    student: {
      name: p.name,
      roll_no: p.roll_no,
      email: me.email,
      department: p.department,
      branch: p.branch,
      year_of_study: p.year_of_study,
    },
    attended,
    competitions: attended.filter((e) => COMPETITIVE.has(e.category ?? "")),
    // Results count once the admin has published them.
    awards: (wins.data ?? [])
      .flatMap((w) => {
        const e = events.get(w.event_id);
        return e?.raw.results_status === "published"
          ? [{ ...e.row, position: String(w.position), prize: w.prize ?? null }]
          : [];
      })
      .sort(newest),
    certificates: (certs.data ?? [])
      .filter((c) => !c.revoked_at)
      .map((c) => ({
        id: c.id,
        serial: c.serial,
        kind: c.kind,
        event: one(c.events as { name: string } | null)?.name ?? "Event",
        issued_at: c.issued_at,
      })),
    clubs: (clubs.data ?? []).map((c) => ({
      name: one(c.clubs as unknown as { name: string } | null)?.name ?? "Club",
      role: LEADS[c.role] ?? "Member",
      since: c.joined_at,
    })),
    volunteering: (vols.data ?? [])
      .flatMap((v) => {
        const e = events.get(v.event_id);
        return e ? [{ ...e.row, duty: v.duty as string }] : [];
      })
      .sort(newest),
    leadership: [
      ...(clubs.data ?? [])
        .filter((c) => LEADS[c.role])
        .map((c) => ({
          title: LEADS[c.role],
          where:
            one(c.clubs as unknown as { name: string } | null)?.name ?? "Club",
          date: c.joined_at as string | null,
        })),
      ...(led.data ?? []).flatMap((t) => {
        const e = events.get(t.event_id);
        return e
          ? [
              {
                title: `Team leader, ${t.name}`,
                where: e.row.name,
                date: e.row.date,
              },
            ]
          : [];
      }),
    ],
  };
  return ok(body);
}
