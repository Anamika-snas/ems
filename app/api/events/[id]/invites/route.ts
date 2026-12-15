/**
 * app/api/events/[id]/invites/route.ts
 *
 * Inviting teammates to a team event.
 *   GET    → { available, sent, received }  invitations the caller's team
 *            sent (leader) and pending ones the caller got for this event
 *   POST   { who }  → the team leader invites a student by roll number or
 *            account email; the student is notified
 *   PATCH  { id, action: "accept", details?, ticket_id? }
 *          { id, action: "decline" }  → the invited student answers
 *   DELETE ?id=  → the leader takes an invitation back
 */

import { z } from "zod";
import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireStudent } from "@/lib/auth/require-student";
import { isMissing } from "@/lib/auth/require-staff";
import {
  COLLEGE_EMAIL_DOMAIN,
  normalizeRoll,
  parseRoll,
  rollFromEmail,
} from "@/lib/college/roll";
import { allowsTeams, eventStage } from "@/lib/events/lifecycle";
import { enterTeam } from "@/lib/events/enter-team";
import { notifyUsers } from "@/lib/notifications";
import { inviteSchema } from "@/lib/student/schemas";
import { eventIdSchema, studentDetailsSchema } from "@/lib/api/schemas";
import {
  badRequest,
  conflict,
  created,
  forbidden,
  notFound,
  ok,
  serverError,
  validationError,
} from "@/lib/api/response";

type RouteContext = { params: Promise<{ id: string }> };

export interface TeamInvite {
  id: string;
  team_name: string;
  /** The invited student (sent) or who invited (received). */
  person: string;
  status: "pending" | "accepted" | "declined" | "cancelled";
}

type Named = { name?: string; full_name?: string; email?: string };
const one = (v: unknown) => (Array.isArray(v) ? v[0] : v) as Named | null;
const label = (u: Named | null) =>
  u?.full_name || rollFromEmail(u?.email) || u?.email || "Student";

async function begin(ctx: RouteContext) {
  const { id } = await ctx.params;
  if (!eventIdSchema.safeParse(id).success)
    return { error: badRequest("Invalid event id") };
  const guard = await requireStudent();
  if (guard.error) return { error: guard.error };
  return { eventId: id, me: guard.student, error: null };
}

/** The team the caller leads for this event, or null. */
async function myTeam(eventId: string, email: string) {
  const { data } = await supabaseAdmin
    .from("event_teams")
    .select("id, name, invite_code, leader_email")
    .eq("event_id", eventId)
    .eq("leader_email", email)
    .maybeSingle();
  return data;
}

export async function GET(_req: Request, ctx: RouteContext) {
  const b = await begin(ctx);
  if (b.error) return b.error;
  const team = await myTeam(b.eventId, b.me.email);
  const [sent, received] = await Promise.all([
    team
      ? supabaseAdmin
          .from("team_invites")
          .select("id, status, users!invitee_id(full_name, email)")
          .eq("team_id", team.id)
          .in("status", ["pending", "declined"])
          .order("created_at")
      : Promise.resolve({ data: [], error: null }),
    supabaseAdmin
      .from("team_invites")
      .select(
        "id, status, event_teams(name), users!invited_by(full_name, email)"
      )
      .eq("event_id", b.eventId)
      .eq("invitee_id", b.me.id)
      .eq("status", "pending"),
  ]);
  if (received.error) {
    if (isMissing(received.error.code))
      return ok({ available: false, sent: [], received: [] });
    logger.error("[invites] read:", received.error.message);
    return serverError("Could not load invitations");
  }
  const shape = (r: Record<string, unknown>, teamName: string): TeamInvite => ({
    id: r.id as string,
    team_name: teamName,
    person: label(one(r.users)),
    status: r.status as TeamInvite["status"],
  });
  return ok({
    available: true,
    sent: (sent.data ?? []).map((r) => shape(r, team!.name)),
    received: (received.data ?? []).map((r) =>
      shape(r, one(r.event_teams)?.name ?? "Team")
    ),
  });
}

export async function POST(req: Request, ctx: RouteContext) {
  const b = await begin(ctx);
  if (b.error) return b.error;
  const parsed = inviteSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return validationError(parsed.error.issues);

  const [{ data: ev }, team] = await Promise.all([
    supabaseAdmin.from("events").select("*").eq("id", b.eventId).maybeSingle(),
    myTeam(b.eventId, b.me.email),
  ]);
  if (!ev) return notFound("Event not found");
  if (!allowsTeams(ev.participation))
    return conflict("This is not a team event.");
  if (!team) return forbidden("Only the team leader can invite teammates.");
  if (eventStage(ev) !== "registration_open")
    return conflict("Registration is closed for this event.");

  const who = parsed.data.who;
  const email = who.includes("@")
    ? who.toLowerCase()
    : parseRoll(who)
      ? `${normalizeRoll(who).toLowerCase()}@${COLLEGE_EMAIL_DOMAIN}`
      : null;
  if (!email)
    return badRequest("Enter a roll number like 24R21A0501, or an email.");
  if (email === b.me.email) return badRequest("You're already in the team.");

  const { data: user } = await supabaseAdmin
    .from("users")
    .select("*")
    .eq("email", email)
    .maybeSingle();
  if (
    !user ||
    user.is_active === false ||
    ["admin", "club", "faculty"].includes(user.role)
  )
    return notFound(
      "No student account with that roll number. Share the invite code instead."
    );

  const [{ data: taken }, { count: members }, { count: waiting }] =
    await Promise.all([
      supabaseAdmin
        .from("event_team_members")
        .select("id")
        .eq("event_id", b.eventId)
        .eq("email", email)
        .maybeSingle(),
      supabaseAdmin
        .from("event_team_members")
        .select("id", { count: "exact", head: true })
        .eq("team_id", team.id),
      supabaseAdmin
        .from("team_invites")
        .select("id", { count: "exact", head: true })
        .eq("team_id", team.id)
        .eq("status", "pending"),
    ]);
  if (taken)
    return conflict("That student is already in a team for this event.");
  if (ev.team_max && (members ?? 0) >= ev.team_max)
    return conflict("Your team is already full.");
  if (ev.team_max && (members ?? 0) + (waiting ?? 0) >= ev.team_max)
    return conflict(
      "Every open place already has an invitation. Take one back first."
    );

  const { data: invite, error } = await supabaseAdmin
    .from("team_invites")
    .insert({
      team_id: team.id,
      event_id: b.eventId,
      invitee_id: user.id,
      invited_by: b.me.id,
    })
    .select("id, status")
    .single();
  if (error) {
    if (error.code === "23505") return conflict("You already invited them.");
    logger.error("[invites] insert:", error.message);
    return serverError("Could not send the invitation");
  }
  await notifyUsers([user.id], {
    kind: "team_invite",
    title: `Team invitation: ${team.name}`,
    body: `Join the team for ${ev.name}. Accept or decline on the event page.`,
    href: `/events/${b.eventId}#team`,
    event_id: b.eventId,
    dedupe_key: `invite:${invite.id}`,
  });
  return created({
    invite: {
      id: invite.id,
      team_name: team.name,
      person: label(user),
      status: invite.status,
    } satisfies TeamInvite,
  });
}

const answerSchema = z.discriminatedUnion("action", [
  z.strictObject({
    id: eventIdSchema,
    action: z.literal("accept"),
    details: studentDetailsSchema.optional(),
    ticket_id: eventIdSchema.optional(),
  }),
  z.strictObject({ id: eventIdSchema, action: z.literal("decline") }),
]);

export async function PATCH(req: Request, ctx: RouteContext) {
  const b = await begin(ctx);
  if (b.error) return b.error;
  const parsed = answerSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return validationError(parsed.error.issues);
  const input = parsed.data;

  const { data: invite } = await supabaseAdmin
    .from("team_invites")
    .select("id, team_id, invited_by, status, event_teams(name, invite_code)")
    .eq("id", input.id)
    .eq("event_id", b.eventId)
    .eq("invitee_id", b.me.id)
    .maybeSingle();
  if (!invite) return notFound("Invitation not found");
  if (invite.status !== "pending")
    return conflict("This invitation is no longer open.");
  const team = one(invite.event_teams) as {
    name: string;
    invite_code: string;
  } | null;
  if (!team) return notFound("That team no longer exists");

  const now = new Date().toISOString();
  if (input.action === "accept") {
    const { data: ev } = await supabaseAdmin
      .from("events")
      .select("*")
      .eq("id", b.eventId)
      .maybeSingle();
    if (!ev) return notFound("Event not found");
    const entered = await enterTeam(b.me, ev, b.eventId, {
      code: team.invite_code,
      details: input.details,
      ticket_id: input.ticket_id,
    });
    if (entered.error) return entered.error;
  }
  const { error } = await supabaseAdmin
    .from("team_invites")
    .update({
      status: input.action === "accept" ? "accepted" : "declined",
      responded_at: now,
    })
    .eq("id", invite.id);
  if (error) logger.error("[invites] answer:", error.message);
  if (input.action === "accept") {
    // One team per event: their other invitations for it lapse.
    await supabaseAdmin
      .from("team_invites")
      .update({ status: "cancelled", responded_at: now })
      .eq("event_id", b.eventId)
      .eq("invitee_id", b.me.id)
      .eq("status", "pending");
  } else if (error) return serverError("Could not save your answer");

  if (invite.invited_by)
    await notifyUsers([invite.invited_by], {
      kind: "team_invite",
      title: `${rollFromEmail(b.me.email) ?? b.me.email} ${input.action === "accept" ? "joined" : "declined to join"} ${team.name}`,
      href: `/events/${b.eventId}#team`,
      event_id: b.eventId,
      dedupe_key: `invite:${invite.id}:${input.action}`,
    });
  return ok({ id: invite.id, accepted: input.action === "accept" });
}

export async function DELETE(req: Request, ctx: RouteContext) {
  const b = await begin(ctx);
  if (b.error) return b.error;
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!eventIdSchema.safeParse(id).success)
    return badRequest("Invalid invitation");
  const team = await myTeam(b.eventId, b.me.email);
  if (!team) return forbidden("Only the team leader can do this.");
  const { data, error } = await supabaseAdmin
    .from("team_invites")
    .update({ status: "cancelled", responded_at: new Date().toISOString() })
    .eq("id", id)
    .eq("team_id", team.id)
    .eq("status", "pending")
    .select("id");
  if (error) return serverError("Could not take the invitation back");
  if (!data?.length) return notFound("Invitation not found");
  return ok({ id });
}
