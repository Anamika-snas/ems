/**
 * app/api/club/members/route.ts
 *
 * The signed-in club's members (students who joined from the club page).
 *   GET    → { available, members: [{ id, name, email, roll_no, branch,
 *            year_of_study, role, joined_at }] }
 *   PATCH  → { id, role: "member" | "core" | "lead" | "president" }
 *   DELETE → ?id=<member id>  (soft remove; the student can join again)
 *
 * A club account works on its own members. The college admin, and a
 * faculty coordinator for reading only, pass ?clubId=<club>. Only one
 * president per club: naming a new one makes the old one a lead.
 */

import { z } from "zod";
import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { readAll } from "@/lib/supabase/read-all";
import { requireClubManager } from "@/lib/auth/require-club";
import { getActor } from "@/lib/auth/actor";
import { requireStaff, staffCanSee } from "@/lib/auth/require-staff";
import { audit } from "@/lib/audit/log";
import { rollFromEmail, studentDetails } from "@/lib/college/roll";
import { eventIdSchema } from "@/lib/api/schemas";
import {
  badRequest,
  forbidden,
  notFound,
  ok,
  serverError,
  validationError,
} from "@/lib/api/response";

const clubParam = (req: Request) => new URL(req.url).searchParams.get("clubId");

/** Who may read this club's members: the club itself, admin, its faculty. */
async function readerClub(req: Request) {
  const actor = await getActor();
  if (actor?.role === "club") return { clubId: actor.id, error: null };
  const guard = await requireStaff();
  if (guard.error) return { clubId: null, error: guard.error };
  const clubId = clubParam(req);
  if (!clubId || !eventIdSchema.safeParse(clubId).success)
    return { clubId: null, error: badRequest("Pick a club first") };
  if (!staffCanSee(guard.staff, clubId))
    return { clubId: null, error: forbidden("Not one of your clubs") };
  return { clubId, error: null };
}

export async function GET(req: Request) {
  const guard = await readerClub(req);
  if (guard.error) return guard.error;

  const { data, error } = await readAll((from, to) =>
    supabaseAdmin
      .from("club_members")
      .select("id, name, email, role, joined_at")
      .eq("club_id", guard.clubId)
      .eq("status", "active")
      .order("joined_at", { ascending: false })
      .order("id")
      .range(from, to)
  );
  if (error) {
    // Table not created yet: tell the page instead of failing.
    logger.warn("[club/members]", error.message);
    return ok({ available: false, members: [] });
  }

  const members = (data ?? []).map((m) => {
    const roll_no = rollFromEmail(m.email);
    return { ...m, roll_no, ...studentDetails({ roll_no }) };
  });
  return ok({ available: true, members });
}

const patchSchema = z.strictObject({
  id: eventIdSchema,
  role: z.enum(["member", "core", "lead", "president"]),
});

export async function PATCH(req: Request) {
  const guard = await requireClubManager(clubParam(req));
  if (guard.error) return guard.error;
  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return validationError(parsed.error.issues);
  const { id, role } = parsed.data;

  const { data: before } = await supabaseAdmin
    .from("club_members")
    .select("id, role, name, email")
    .eq("id", id)
    .eq("club_id", guard.clubId)
    .maybeSingle();
  if (!before) return notFound("Member not found");

  if (role === "president") {
    const { error } = await supabaseAdmin
      .from("club_members")
      .update({ role: "lead" })
      .eq("club_id", guard.clubId)
      .eq("role", "president")
      .neq("id", id);
    if (error) {
      // The lead/president roles need the governance migration.
      logger.warn("[club/members] president swap:", error.message);
      return serverError("Could not update member");
    }
  }
  const { error } = await supabaseAdmin
    .from("club_members")
    .update({ role })
    .eq("id", id)
    .eq("club_id", guard.clubId);
  if (error) {
    logger.warn("[club/members] role update:", error.message);
    return error.code === "23514"
      ? badRequest("Run the admin governance migration to use this role")
      : serverError("Could not update member");
  }
  await audit({
    actor: guard.actor,
    action: "club.member_role",
    entity: "club",
    entityId: guard.clubId,
    details: {
      member: before.name || before.email,
      before: before.role,
      after: role,
    },
  });
  return ok({ id });
}

export async function DELETE(req: Request) {
  const guard = await requireClubManager(clubParam(req));
  if (guard.error) return guard.error;
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!eventIdSchema.safeParse(id).success) return badRequest("Invalid member");

  const { data, error } = await supabaseAdmin
    .from("club_members")
    .update({ status: "removed" })
    .eq("id", id)
    .eq("club_id", guard.clubId)
    .select("id")
    .maybeSingle();
  if (error) return serverError("Could not remove member");
  if (!data) return notFound("Member not found");
  return ok({ id });
}
