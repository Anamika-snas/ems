/**
 * lib/events/enter-team.ts  (server only)
 *
 * Starting or joining a team registers the student for the event. The same
 * checks run whether they typed an invite code or accepted an invitation:
 * college roll number, contact number, registration window, year and
 * branch. Size limits and "one team per event" are enforced in Postgres
 * (team_create / team_join) under a row lock.
 */

import "server-only";
import type { NextResponse } from "next/server";
import type { Actor } from "@/lib/auth/actor";
import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import {
  checkRegistration,
  type RuleEvent,
} from "@/lib/events/registration-rules";
import { notifyUsers } from "@/lib/notifications";
import {
  loadStudentProfile,
  participantDetails,
  saveParticipantDetails,
} from "@/lib/college/student-profile";
import {
  badRequest,
  conflict,
  forbidden,
  notFound,
  serverError,
  type ApiErrorBody,
} from "@/lib/api/response";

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

export function mapTeamError(message: string) {
  const key = Object.keys(DB_ERRORS).find((k) => message.includes(k));
  if (!key) return null;
  const [status, text] = DB_ERRORS[key];
  if (status === 400) return badRequest(text);
  if (status === 403) return forbidden(text);
  if (status === 404) return notFound(text);
  return conflict(text);
}

type Entry = {
  details?: { name?: string; section?: string; phone?: string };
  ticket_id?: string;
} & ({ create: string } | { code: string });

export async function enterTeam(
  actor: Actor,
  ev: RuleEvent & { id?: string; name?: string | null },
  eventId: string,
  input: Entry
): Promise<
  | { teamId: string; error: null }
  | { teamId: null; error: NextResponse<ApiErrorBody> }
> {
  const fail = (error: NextResponse<ApiErrorBody>) => ({
    teamId: null,
    error,
  });
  const profile = await loadStudentProfile(actor.email);
  // Each member is a real student with a college roll number.
  if (!profile.roll_no)
    return fail(
      conflict(
        "Join with your college account (roll number email, like 24r21a0501@mlrit.ac.in)."
      )
    );
  const details = participantDetails(profile, input.details);
  if (!details.phone) return fail(badRequest("Add your contact number."));
  // Team count is checked inside team_create; a team that exists may still
  // take members.
  const check = checkRegistration(
    ev,
    { ...actor, departmentId: profile.department_id },
    0
  );
  if (!check.ok) return fail(conflict(check.reason));

  const base = {
    p_event_id: eventId,
    p_email: actor.email,
    p_name: details.name,
    p_ticket_id: input.ticket_id ?? null,
  };
  const { data: teamId, error } =
    "create" in input
      ? await supabaseAdmin.rpc("team_create", {
          ...base,
          p_team_name: input.create,
        })
      : await supabaseAdmin.rpc("team_join", { ...base, p_code: input.code });
  if (error) {
    const mapped = mapTeamError(error.message);
    if (mapped) return fail(mapped);
    logger.error("[teams] enter error:", error.message);
    return fail(serverError("Could not update the team. Please try again."));
  }
  await saveParticipantDetails(eventId, actor.email, details, input.details);
  await notifyUsers([actor.id], {
    kind: "registration",
    title: `You're registered for ${ev.name ?? "the event"}`,
    body:
      "create" in input
        ? `Your team "${input.create}" is set up. Invite your teammates.`
        : "You joined the team.",
    href: `/events/${eventId}#team`,
    event_id: eventId,
    dedupe_key: `team:${teamId}:joined`,
  });
  return { teamId: teamId as string, error: null };
}
