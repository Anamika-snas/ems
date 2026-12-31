/**
 * app/api/events/[id]/live/route.ts
 *
 * GET → everything the live event dashboard shows, computed from the
 *       event's own registration and attendance rows. Club that runs the
 *       event or the admin. The page polls it every few seconds.
 */

import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { readAll } from "@/lib/supabase/read-all";
import { requireEventManager } from "@/lib/auth/require-event-manager";
import { ok, serverError } from "@/lib/api/response";
import {
  breakdown,
  growth,
  liveStats,
  participants,
  type LiveAttendance,
  type LiveRegistration,
} from "@/lib/events/live-stats";
import { eventStage, STAGE_LABEL } from "@/lib/events/lifecycle";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: RouteContext) {
  const { id } = await params;
  const guard = await requireEventManager(id, { readOnly: true });
  if (guard.error) return guard.error;

  const [ev, tickets, regs, att, log] = await Promise.all([
    supabaseAdmin.from("events").select("*").eq("id", id).maybeSingle(),
    supabaseAdmin
      .from("event_tickets")
      .select("available_quantity")
      .eq("event_id", id),
    readAll((from, to) =>
      supabaseAdmin
        .from("event_participants")
        .select("*")
        .eq("event_id", id)
        .order("registration_date", { ascending: true })
        .order("id")
        .range(from, to)
    ),
    readAll((from, to) =>
      supabaseAdmin
        .from("event_attendance")
        .select("*")
        .eq("event_id", id)
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to)
    ),
    supabaseAdmin
      .from("event_attendance_log")
      .select("id, action, method, name, detail, created_at")
      .eq("event_id", id)
      .order("created_at", { ascending: false })
      .limit(25),
  ]);
  if (ev.error || regs.error || att.error || !ev.data) {
    logger.error(
      "[live] load",
      ev.error?.message ?? regs.error?.message ?? att.error?.message
    );
    return serverError("Could not load the event");
  }

  const event = ev.data;
  const ticketCap = (tickets.data ?? []).reduce(
    (s, t) => s + (Number(t.available_quantity) || 0),
    0
  );
  const capacity = tickets.data?.length
    ? ticketCap || null
    : Number(event.estimated_participants) || null;

  const now = new Date();
  const start = event.start_datetime ? new Date(event.start_datetime) : now;
  const people = participants(
    (regs.data ?? []) as LiveRegistration[],
    (att.data ?? []) as LiveAttendance[],
    start
  );
  const attendees = (att.data ?? []) as LiveAttendance[];
  const stage = eventStage(event, now);

  return ok({
    generated_at: now.toISOString(),
    event: {
      id: event.id,
      name: event.name,
      start_datetime: event.start_datetime,
      end_datetime: event.end_datetime,
      registration_closes_at: event.registration_closes_at ?? null,
      stage,
      stage_label: STAGE_LABEL[stage],
    },
    stats: liveStats(people, attendees.length, capacity),
    growth: growth(people),
    departments: breakdown(people, "department"),
    years: breakdown(people, "year"),
    participants: people,
    recent: attendees.slice(0, 8).map((a) => ({
      id: a.id,
      name: a.name,
      roll_no: a.roll_no,
      at: a.created_at,
      method: a.method ?? "manual",
      walk_in: !a.participant_id,
    })),
    // Audit table missing (migration pending) → no history yet.
    log: log.error ? null : (log.data ?? []),
  });
}
