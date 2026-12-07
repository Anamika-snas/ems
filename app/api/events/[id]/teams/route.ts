/**
 * app/api/events/[id]/teams/route.ts
 *
 * Teams for a team event (events.participation = 'team').
 *   GET  → students: their own team (members, invite code)
 *          club / admin / faculty managing the event: every team
 *   POST → { action: "create", name }   start a team, become its leader
 *          { action: "join", code }     join with the leader's invite code
 *          { action: "leave" }          leave (a leader only once alone)
 *          { action: "remove", email }  leader removes a member
 *
 * Every member registers from their own student account, so each one is
 * checked: student role, registration window, year and branch. Size limits
 * and writes run in Postgres (team_create / team_join / team_leave in
 * supabase/migrations/20261209000000_event_teams.sql) under a row lock.
 */

import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getActor, type Actor } from "@/lib/auth/actor";
import { checkRegistration } from "@/lib/events/registration-rules";
import { allowsTeams } from "@/lib/events/lifecycle";
import { eventIdSchema, teamActionSchema } from "@/lib/api/schemas";
import { parseRoll, rollFromEmail } from "@/lib/college/roll";
import {
  loadStudentProfile,
  participantDetails,
  saveParticipantDetails,
} from "@/lib/college/student-profile";
import {
  badRequest,
  conflict,
  created,
  forbidden,
  notFound,
  ok,
  serverError,
  unauthorized,
  validationError,
} from "@/lib/api/response";

type RouteContext = { params: Promise<{ id: string }> };

export interface TeamMember {
  name: string | null;
  email: string;
  role: "leader" | "member";
  roll_no: string | null;
  branch: string | null;
  year_of_study: number | null;
}

export interface Team {
  id: string;
  name: string;
  /** Shown to the team's own members and the event's managers. */
  invite_code: string;
  leader_email: string;
  members: TeamMember[];
  /** Has at least team_min members. */
  complete: boolean;
}

export interface TeamsInfo {
  participation: "individual" | "team" | "both";
  team_min: number | null;
  team_max: number | null;
  /** Students: their team (or null). */
  mine: Team | null;
  /** Managers only: every team. */
  teams: Team[] | null;
}

/** Postgres exception → message for the student. */
const DB_ERRORS: Record<string, [number, string]> = {
  TEAM_NAME_REQUIRED: [400, "Give your team a name."],
  NOT_TEAM_EVENT: [409, "This is not a team event."],
  ALREADY_IN_TEAM: [409, "You're already in a team for this event."],
  TEAM_NAME_TAKEN: [409, "That team name is taken. Pick another."],
  TEAMS_FULL: [409, "No more teams can join this event."],
  TEAM_NOT_FOUND: [404, "No team with that invite code for this event."],
  TEAM_FULL: [409, "That team is already full."],
  NOT_TEAM_LEADER: [403, "Only the team leader can remove members."],
  LEADER_HAS_MEMBERS: [
    409,
    "Remove your teammates first, or ask them to leave. Then you can leave.",
  ],
  EVENT_NOT_OPEN: [409, "Registration is not open for this event."],
  EVENT_ENDED: [409, "This event has ended."],
  TICKET_REQUIRED: [400, "Choose a pass first."],
  TICKET_NOT_FOUND: [400, "That pass is not available for this event."],
};

function mapDbError(message: string) {
  const key = Object.keys(DB_ERRORS).find((k) => message.includes(k));
  if (!key) return null;
  const [status, text] = DB_ERRORS[key];
  if (status === 400) return badRequest(text);
  if (status === 403) return forbidden(text);
  if (status === 404) return notFound(text);
  return conflict(text);
}

function manages(actor: Actor, ev: { club_id: string | null; hosted: string }) {
  if (actor.role === "admin") return true;
  if (actor.role === "club") return ev.club_id === actor.id;
  if (actor.role === "faculty") return ev.hosted === "iic";
  return false;
}

type TeamRow = {
  id: string;
  name: string;
  invite_code: string;
  leader_email: string;
};
type MemberRow = {
  team_id: string;
  email: string;
  name: string | null;
  role: "leader" | "member";
  joined_at: string;
};

function buildTeams(
  teams: TeamRow[],
  members: MemberRow[],
  teamMin: number | null,
  on: Date
): Team[] {
  return teams.map((t) => {
    const list = members
      .filter((m) => m.team_id === t.id)
      .sort((a, b) =>
        a.role === b.role
          ? a.joined_at.localeCompare(b.joined_at)
          : a.role === "leader"
            ? -1
            : 1
      )
      .map((m) => {
        const roll = rollFromEmail(m.email);
        const info = roll ? parseRoll(roll, on) : null;
        return {
          name: m.name,
          email: m.email,
          role: m.role,
          roll_no: roll,
          branch: info?.branch ?? null,
          year_of_study: info?.yearOfStudy ?? null,
        };
      });
    return { ...t, members: list, complete: list.length >= (teamMin ?? 1) };
  });
}

async function readEventId(ctx: RouteContext) {
  const { id } = await ctx.params;
  return eventIdSchema.safeParse(id).success ? id : null;
}

async function loadEvent(id: string) {
  return supabaseAdmin.from("events").select("*").eq("id", id).maybeSingle();
}

export async function GET(_req: Request, ctx: RouteContext) {
  const eventId = await readEventId(ctx);
  if (!eventId) return badRequest("Invalid event id");
  const actor = await getActor();

  const { data: ev, error } = await loadEvent(eventId);
  if (error) {
    logger.error("[teams] event load error:", error.message);
    return serverError("Could not load teams");
  }
  if (!ev) return notFound("Event not found");

  const info: TeamsInfo = {
    participation:
      ev.participation === "team" || ev.participation === "both"
        ? ev.participation
        : "individual",
    team_min: ev.team_min ?? null,
    team_max: ev.team_max ?? null,
    mine: null,
    teams: null,
  };
  if (!actor || !allowsTeams(info.participation)) return ok(info);

  const on = new Date(ev.start_datetime ?? Date.now());
  const isManager = manages(actor, ev);

  let teamIds: string[] | null = null;
  if (!isManager) {
    const { data: me, error: meErr } = await supabaseAdmin
      .from("event_team_members")
      .select("team_id")
      .eq("event_id", eventId)
      .ilike("email", actor.email)
      .maybeSingle();
    if (meErr) {
      logger.error("[teams] member lookup error:", meErr.message);
      return serverError("Could not load teams");
    }
    if (!me) return ok(info);
    teamIds = [me.team_id];
  }

  let tq = supabaseAdmin
    .from("event_teams")
    .select("id, name, invite_code, leader_email")
    .eq("event_id", eventId)
    .order("created_at");
  let mq = supabaseAdmin
    .from("event_team_members")
    .select("team_id, email, name, role, joined_at")
    .eq("event_id", eventId);
  if (teamIds) {
    tq = tq.in("id", teamIds);
    mq = mq.in("team_id", teamIds);
  }
  const [{ data: teams, error: tErr }, { data: members, error: mErr }] =
    await Promise.all([tq, mq]);
  if (tErr || mErr) {
    logger.error("[teams] read error:", (tErr ?? mErr)!.message);
    return serverError("Could not load teams");
  }

  const built = buildTeams(
    (teams ?? []) as TeamRow[],
    (members ?? []) as MemberRow[],
    info.team_min,
    on
  );
  if (isManager) info.teams = built;
  else info.mine = built[0] ?? null;
  return ok(info);
}

export async function POST(req: Request, ctx: RouteContext) {
  const eventId = await readEventId(ctx);
  if (!eventId) return badRequest("Invalid event id");

  const actor = await getActor();
  if (!actor) return unauthorized("Sign in to manage your team");
  if (actor.role !== "student") {
    return forbidden(
      "Only students can register. Sign in with a student account."
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = teamActionSchema.safeParse(body ?? {});
  if (!parsed.success) return validationError(parsed.error.issues);
  const input = parsed.data;

  const { data: ev, error } = await loadEvent(eventId);
  if (error) {
    logger.error("[teams] event load error:", error.message);
    return serverError("Could not update the team");
  }
  if (!ev) return notFound("Event not found");
  if (!allowsTeams(ev.participation))
    return conflict("This is not a team event.");

  const profile = await loadStudentProfile(actor.email);

  if (input.action === "create" || input.action === "join") {
    // Same rules as solo registration, for this student. Team count is
    // checked inside team_create; a team that exists may still take members.
    // Each member is a real student with a college roll number.
    if (!profile.roll_no) {
      return conflict(
        "Join with your college account (roll number email, like 24r21a0501@mlrit.ac.in)."
      );
    }
    const details = participantDetails(profile, input.details);
    if (!details.phone) return badRequest("Add your contact number.");
    const check = checkRegistration(
      ev,
      { ...actor, departmentId: profile.department_id },
      0
    );
    if (!check.ok) return conflict(check.reason);
    const name = details.name;

    const { data: teamId, error: rpcErr } =
      input.action === "create"
        ? await supabaseAdmin.rpc("team_create", {
            p_event_id: eventId,
            p_team_name: input.name,
            p_email: actor.email,
            p_name: name,
            p_ticket_id: input.ticket_id ?? null,
          })
        : await supabaseAdmin.rpc("team_join", {
            p_event_id: eventId,
            p_code: input.code,
            p_email: actor.email,
            p_name: name,
            p_ticket_id: input.ticket_id ?? null,
          });
    if (rpcErr) {
      const mapped = mapDbError(rpcErr.message);
      if (mapped) return mapped;
      logger.error(`[teams] ${input.action} error:`, rpcErr.message);
      return serverError("Could not update the team. Please try again.");
    }
    await saveParticipantDetails(eventId, actor.email, details, input.details);
    return created({ team_id: teamId });
  }

  const { data: done, error: leaveErr } = await supabaseAdmin.rpc(
    "team_leave",
    {
      p_event_id: eventId,
      p_email: actor.email,
      p_member: input.action === "remove" ? input.email : null,
    }
  );
  if (leaveErr) {
    const mapped = mapDbError(leaveErr.message);
    if (mapped) return mapped;
    logger.error("[teams] leave error:", leaveErr.message);
    return serverError("Could not update the team. Please try again.");
  }
  if (!done) return notFound("Not in a team for this event");
  return ok({ left: true });
}
