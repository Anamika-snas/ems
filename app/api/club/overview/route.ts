/**
 * app/api/club/overview/route.ts
 *
 * GET → the signed-in club's dashboard numbers, all counted from records:
 *   events { total, upcoming, ongoing, completed, pending, drafts, rejected }
 *   registrations { total, confirmed, waitlist }
 *   members (null until club membership is set up)
 *   recent: latest registrations and latest event changes
 */

import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireClub } from "@/lib/auth/require-club";
import { memberCount, timing } from "@/lib/clubs/stats";
import { isLive } from "@/lib/events/visibility";
import { ok, serverError } from "@/lib/api/response";

export async function GET() {
  const guard = await requireClub();
  if (guard.error) return guard.error;
  const clubId = guard.club.id;

  const { data: events, error } = await supabaseAdmin
    .from("events")
    .select(
      "id, name, status, publish_at, start_datetime, end_datetime, updated_at"
    )
    .eq("club_id", clubId)
    .order("updated_at", { ascending: false });
  if (error) {
    logger.error("[club/overview] events", error.message);
    return serverError("Could not load your events");
  }

  const now = Date.now();
  const ev = {
    total: events.length,
    upcoming: 0,
    ongoing: 0,
    completed: 0,
    pending: 0,
    drafts: 0,
    rejected: 0,
  };
  for (const e of events) {
    if (e.status === "pending_approval" || e.status === "under_review")
      ev.pending++;
    else if (e.status === "draft") ev.drafts++;
    else if (e.status === "rejected") ev.rejected++;
    else if (isLive(e)) ev[timing({ ...e, club_id: clubId }, now)]++;
  }

  const ids = events.map((e) => e.id);
  const names = new Map(events.map((e) => [e.id, e.name as string]));
  const regs = { total: 0, confirmed: 0, waitlist: 0 };
  let recentRegs: {
    name: string;
    event: string;
    event_id: string;
    at: string;
    status: string;
  }[] = [];

  if (ids.length) {
    const base = () =>
      supabaseAdmin
        .from("event_participants")
        .select("id", { count: "exact", head: true })
        .in("event_id", ids);
    const count = (
      f: (q: ReturnType<typeof base>) => ReturnType<typeof base>
    ) => f(base());
    const [all, confirmed, waitlist, recent] = await Promise.all([
      count((q) => q),
      count((q) =>
        q.eq("registration_status", "approved").neq("pass_type", "waitlist")
      ),
      count((q) => q.eq("pass_type", "waitlist")),
      supabaseAdmin
        .from("event_participants")
        .select(
          "name, event_id, registration_date, registration_status, pass_type"
        )
        .in("event_id", ids)
        .order("registration_date", { ascending: false })
        .limit(8),
    ]);
    if (all.error || recent.error) {
      logger.error("[club/overview] registrations");
      return serverError("Could not load registrations");
    }
    regs.total = all.count ?? 0;
    regs.confirmed = confirmed.count ?? 0;
    regs.waitlist = waitlist.count ?? 0;
    recentRegs = (recent.data ?? []).map((r) => ({
      name: r.name,
      event: names.get(r.event_id) ?? "Event",
      event_id: r.event_id,
      at: r.registration_date,
      status: r.pass_type === "waitlist" ? "waitlist" : r.registration_status,
    }));
  }

  return ok({
    events: ev,
    registrations: regs,
    members: await memberCount(clubId),
    recent: {
      registrations: recentRegs,
      events: events.slice(0, 6).map((e) => ({
        id: e.id,
        name: e.name,
        status: e.status,
        at: e.updated_at,
      })),
    },
  });
}
