/**
 * app/api/me/registrations/route.ts
 *
 * GET → the signed-in student's registrations with the event, their team,
 *       whether they were checked in, whether they gave feedback, and
 *       whether (and until when) they may cancel.
 */

import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireStudent } from "@/lib/auth/require-student";
import { isMissing } from "@/lib/auth/require-staff";
import {
  cancellationRule,
  type CancellationRule,
} from "@/lib/events/cancellation";
import { statusOf } from "@/lib/events/live-stats";
import { mineFilter } from "@/lib/student/records";
import { ok, serverError } from "@/lib/api/response";

export interface MyRegistrationRow {
  id: string;
  event_id: string;
  status: "confirmed" | "pending" | "waitlist" | "rejected";
  registered_at: string | null;
  pass: string | null;
  checked_in_at: string | null;
  feedback_given: boolean;
  cancellation: CancellationRule;
  team: { id: string; name: string; members: number } | null;
  event: {
    id: string;
    name: string;
    start_datetime: string | null;
    end_datetime: string | null;
    venue: string | null;
    city: string | null;
    status: string | null;
    cancelled: boolean;
    club: string | null;
  };
}

export async function GET() {
  const guard = await requireStudent();
  if (guard.error) return guard.error;
  const me = guard.student;

  const { data: regs, error } = await supabaseAdmin
    .from("event_participants")
    .select("*")
    .eq("email", me.email)
    .limit(500);
  if (error) {
    logger.error("[me/registrations]", error.message);
    return serverError("Could not load your registrations");
  }
  if (!regs?.length)
    return ok({
      registrations: [] as MyRegistrationRow[],
      feedback_available: true,
    });

  const eventIds = [...new Set(regs.map((r) => r.event_id as string))];
  const ticketIds = [
    ...new Set(regs.map((r) => r.ticket_id as string | null).filter(Boolean)),
  ] as string[];
  const [events, attendance, given, mine, tickets] = await Promise.all([
    supabaseAdmin.from("events").select("*, clubs(name)").in("id", eventIds),
    supabaseAdmin
      .from("event_attendance")
      .select("event_id, created_at")
      .in("event_id", eventIds)
      .or(mineFilter(me.email)),
    supabaseAdmin
      .from("event_feedback")
      .select("event_id")
      .eq("user_id", me.id),
    supabaseAdmin
      .from("event_team_members")
      .select("team_id, event_id")
      .eq("email", me.email),
    ticketIds.length
      ? supabaseAdmin
          .from("event_tickets")
          .select("id, name")
          .in("id", ticketIds)
      : Promise.resolve({ data: [] as { id: string; name: string }[] }),
  ]);
  // Without these, an attended event would read as not attended, or ask for
  // feedback that was already given. No feedback table yet is fine.
  const failed =
    events.error ??
    attendance.error ??
    (isMissing(given.error?.code) ? null : given.error);
  if (failed) {
    logger.error("[me/registrations]", failed.message);
    return serverError("Could not load your registrations");
  }
  const teamIds = (mine.data ?? []).map((m) => m.team_id as string);
  const [teams, mates] = teamIds.length
    ? await Promise.all([
        supabaseAdmin.from("event_teams").select("id, name").in("id", teamIds),
        supabaseAdmin
          .from("event_team_members")
          .select("team_id")
          .in("team_id", teamIds),
      ])
    : [{ data: [] }, { data: [] }];

  const rows: MyRegistrationRow[] = [];
  for (const r of regs) {
    const e = events.data?.find((x) => x.id === r.event_id);
    if (!e) continue; // deleted event: nothing to show
    const checked =
      (attendance.data ?? []).find((a) => a.event_id === e.id)?.created_at ??
      null;
    const teamId = (mine.data ?? []).find((m) => m.event_id === e.id)?.team_id;
    const team = (teams.data ?? []).find((t) => t.id === teamId);
    const club = Array.isArray(e.clubs) ? e.clubs[0] : e.clubs;
    rows.push({
      id: r.id,
      event_id: e.id,
      status: statusOf(r),
      registered_at: r.registration_date ?? null,
      pass:
        (tickets.data ?? []).find((t) => t.id === r.ticket_id)?.name ?? null,
      checked_in_at: checked,
      feedback_given: !!(given.data ?? []).find((g) => g.event_id === e.id),
      cancellation: cancellationRule(e, !!checked),
      team: team
        ? {
            id: team.id,
            name: team.name,
            members: (mates.data ?? []).filter((m) => m.team_id === team.id)
              .length,
          }
        : null,
      event: {
        id: e.id,
        name: e.name,
        start_datetime: e.start_datetime,
        end_datetime: e.end_datetime,
        venue: e.venue,
        city: e.city,
        status: e.status,
        cancelled: e.status === "cancelled",
        club: club?.name ?? null,
      },
    });
  }
  // False until the feedback table is set up.
  return ok({ registrations: rows, feedback_available: !given.error });
}
