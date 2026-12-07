/**
 * app/api/me/teams/route.ts
 *
 * GET → the signed-in student's teams, one per team event, with the event
 * name, team size and their role. Full team details (members, invite code)
 * come from /api/events/[id]/teams.
 */

import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getActor } from "@/lib/auth/actor";
import { ok, serverError, unauthorized } from "@/lib/api/response";

export interface MyTeam {
  team_id: string;
  team_name: string;
  role: "leader" | "member";
  members: number;
  event_id: string;
  event_name: string;
  start_datetime: string | null;
  team_min: number | null;
  team_max: number | null;
}

export async function GET() {
  const actor = await getActor();
  if (!actor) return unauthorized("Not authenticated");

  const { data: mine, error } = await supabaseAdmin
    .from("event_team_members")
    .select("team_id, role, event_id")
    .ilike("email", actor.email);
  if (error) {
    logger.error("[me/teams] read error:", error.message);
    return serverError("Could not load your teams");
  }
  if (!mine?.length) return ok({ teams: [] as MyTeam[] });

  const teamIds = mine.map((m) => m.team_id);
  const eventIds = [...new Set(mine.map((m) => m.event_id))];
  const [teamsRes, countRes, eventsRes] = await Promise.all([
    supabaseAdmin.from("event_teams").select("id, name").in("id", teamIds),
    supabaseAdmin
      .from("event_team_members")
      .select("team_id")
      .in("team_id", teamIds),
    supabaseAdmin
      .from("events")
      .select("id, name, start_datetime, team_min, team_max")
      .in("id", eventIds),
  ]);
  const failed = [teamsRes, countRes, eventsRes].find((r) => r.error);
  if (failed?.error) {
    logger.error("[me/teams] read error:", failed.error.message);
    return serverError("Could not load your teams");
  }

  const teams: MyTeam[] = mine.map((m) => {
    const t = teamsRes.data?.find((x) => x.id === m.team_id);
    const e = eventsRes.data?.find((x) => x.id === m.event_id);
    return {
      team_id: m.team_id,
      team_name: t?.name ?? "Team",
      role: m.role,
      members: (countRes.data ?? []).filter((c) => c.team_id === m.team_id)
        .length,
      event_id: m.event_id,
      event_name: e?.name ?? "Event",
      start_datetime: e?.start_datetime ?? null,
      team_min: e?.team_min ?? null,
      team_max: e?.team_max ?? null,
    };
  });
  teams.sort((a, b) =>
    (b.start_datetime ?? "").localeCompare(a.start_datetime ?? "")
  );
  return ok({ teams });
}
