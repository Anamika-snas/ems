/**
 * app/api/admin/faculty/route.ts
 *
 * GET → { faculty: [{ id, name, email, is_active, clubs: [{ id, name, status }],
 *                     pending_events, events_this_semester, actions_90d,
 *                     last_action_at }] }
 * Faculty are users with role "faculty" (made in Accounts). Clubs are
 * assigned on the club itself (PATCH /api/admin/clubs/[id]).
 * "actions_90d" counts what the faculty member did in EMS (audit log).
 */

import logger from "@/lib/logger";
import { requireAdmin } from "@/lib/auth/require-admin";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { readAll, readAllIn } from "@/lib/supabase/read-all";
import { eventStage } from "@/lib/events/lifecycle";
import {
  clubStatusOf,
  semesterOf,
  semesterRange,
} from "@/lib/admin/governance";
import { ok, serverError } from "@/lib/api/response";

export async function GET() {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;

  const since = new Date(Date.now() - 90 * 864e5).toISOString();
  const range = semesterRange(semesterOf(new Date()))!;
  const [users, clubs, logs] = await Promise.all([
    supabaseAdmin
      .from("users")
      .select("id, email, full_name, is_active")
      .eq("role", "faculty")
      .order("full_name"),
    supabaseAdmin.from("clubs").select("*"),
    readAll((from, to) =>
      supabaseAdmin
        .from("audit_logs")
        .select("actor_id, created_at")
        .eq("actor_role", "faculty")
        .gte("created_at", since)
        .order("id")
        .range(from, to)
    ),
  ]);
  if (users.error || clubs.error) {
    logger.error("[admin/faculty]", (users.error ?? clubs.error)?.message);
    return serverError("Could not load faculty");
  }
  const assigned = (clubs.data ?? []).filter((c) => c.faculty_coordinator_id);
  const clubIds = assigned.map((c) => c.id as string);
  const { data: events } = await readAllIn(clubIds, (part, from, to) =>
    supabaseAdmin
      .from("events")
      .select(
        "id, club_id, status, start_datetime, end_datetime, publish_at, archived_at, results_status"
      )
      .in("club_id", part)
      .order("id")
      .range(from, to)
  );

  const faculty = (users.data ?? []).map((u) => {
    const mine = assigned.filter((c) => c.faculty_coordinator_id === u.id);
    const ids = new Set(mine.map((c) => c.id as string));
    const evs = (events ?? []).filter((e) => ids.has(e.club_id as string));
    const acts = (logs.data ?? []).filter((l) => l.actor_id === u.id);
    return {
      id: u.id,
      name: u.full_name ?? null,
      email: u.email,
      is_active: u.is_active !== false,
      clubs: mine.map((c) => ({
        id: c.id as string,
        name: (c.name as string) || "Unnamed club",
        status: clubStatusOf(c),
      })),
      pending_events: evs.filter((e) => {
        const s = eventStage(e);
        return s === "submitted" || s === "under_review";
      }).length,
      events_this_semester: evs.filter(
        (e) =>
          e.status === "approved" &&
          e.start_datetime &&
          String(e.start_datetime).slice(0, 10) >= range.from &&
          String(e.start_datetime).slice(0, 10) <= range.to
      ).length,
      actions_90d: acts.length,
      last_action_at:
        acts
          .map((a) => a.created_at as string)
          .sort()
          .at(-1) ?? null,
    };
  });
  return ok({
    faculty,
    unassigned: (clubs.data ?? []).filter((c) => !c.faculty_coordinator_id)
      .length,
  });
}
