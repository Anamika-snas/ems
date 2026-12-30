/**
 * app/api/club/overview/route.ts
 *
 * GET → the signed-in club's dashboard, all counted from its own records:
 *   events, registrations, next, trend, top, dates  (lib/clubs/overview)
 *   members (null until club membership is set up)
 *   applications: open membership applications (null until set up)
 *   recent: latest registrations and latest event changes
 */

import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireClub } from "@/lib/auth/require-club";
import { all, memberCount } from "@/lib/clubs/stats";
import {
  buildOverview,
  type EventRow,
  type RegistrationRow,
  type TicketRow,
} from "@/lib/clubs/overview";
import { ok, serverError } from "@/lib/api/response";

async function openApplications(clubId: string): Promise<number | null> {
  const { count, error } = await supabaseAdmin
    .from("club_applications")
    .select("id", { count: "exact", head: true })
    .eq("club_id", clubId)
    .in("status", ["submitted", "under_review"]);
  return error ? null : count;
}

export async function GET() {
  const guard = await requireClub();
  if (guard.error) return guard.error;
  const clubId = guard.club.id;

  const { data, error } = await supabaseAdmin
    .from("events")
    .select(
      "id, name, status, publish_at, start_datetime, end_datetime, updated_at, venue, estimated_participants"
    )
    .eq("club_id", clubId)
    .is("archived_at", null)
    .order("updated_at", { ascending: false });
  if (error) {
    logger.error("[club/overview] events", error.message);
    return serverError("Could not load your events");
  }
  const events = (data ?? []) as EventRow[];
  const ids = events.map((e) => e.id);
  const names = new Map(events.map((e) => [e.id, e.name]));

  const [regs, tickets, recent, members, applications] = await Promise.all([
    ids.length
      ? all<RegistrationRow>((from, to) =>
          supabaseAdmin
            .from("event_participants")
            .select(
              "event_id, registration_date, registration_status, pass_type"
            )
            .in("event_id", ids)
            .order("id")
            .range(from, to)
        )
      : { rows: [], error: null },
    ids.length
      ? all<TicketRow>((from, to) =>
          supabaseAdmin
            .from("event_tickets")
            .select("event_id, available_quantity")
            .in("event_id", ids)
            .order("id")
            .range(from, to)
        )
      : { rows: [], error: null },
    ids.length
      ? supabaseAdmin
          .from("event_participants")
          .select(
            "name, event_id, registration_date, registration_status, pass_type"
          )
          .in("event_id", ids)
          .order("registration_date", { ascending: false })
          .limit(6)
      : { data: [], error: null },
    memberCount(clubId),
    openApplications(clubId),
  ]);
  const failed = regs.error ?? tickets.error ?? recent.error?.message;
  if (failed) {
    logger.error("[club/overview] registrations", failed);
    return serverError("Could not load registrations");
  }

  return ok({
    ...buildOverview(events, regs.rows, tickets.rows),
    members,
    applications,
    recent: {
      registrations: (recent.data ?? []).map((r) => ({
        name: r.name,
        event: names.get(r.event_id) || "Untitled event",
        event_id: r.event_id,
        at: r.registration_date,
        status: r.pass_type === "waitlist" ? "waitlist" : r.registration_status,
      })),
      events: events.slice(0, 6).map((e) => ({
        id: e.id,
        name: e.name || "Untitled event",
        status: e.status,
        at: e.updated_at,
      })),
    },
  });
}
