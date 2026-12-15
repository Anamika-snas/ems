/**
 * app/api/me/teams/route.ts
 *
 * GET → the signed-in student's teams, one per team event, with the event
 * name, team size and their role, and the invitations waiting for their
 * answer (none before the team_invites table exists). Full team details (members, invite code)
 * come from /api/events/[id]/teams.
 */

import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getActor } from "@/lib/auth/actor";
import { isMissing } from "@/lib/auth/require-staff";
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

export interface MyInvite {
  id: string;
  event_id: string;
  event_name: string;
  team_name: string;
}

const one = (v: unknown) =>
  (Array.isArray(v) ? v[0] : v) as { name: string } | null;

async function myInvites(userId: string): Promise<MyInvite[]> {
  const { data, error } = await supabaseAdmin
    .from("team_invites")
    .select("id, event_id, events(name), event_teams(name)")
    .eq("invitee_id", userId)
    .eq("status", "pending");
  if (error) {
    if (!isMissing(error.code))
      logger.error("[me/teams] invites:", error.message);
    return [];
  }
  return (data ?? []).map((i) => ({
    id: i.id,
    event_id: i.event_id,
    event_name: one(i.events)?.name ?? "Event",
    team_name: one(i.event_teams)?.name ?? "a team",
  }));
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
  const invites = await myInvites(actor.id);
  if (!mine?.length) return ok({ teams: [] as MyTeam[], invites });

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
  return ok({ teams, invites });
}
