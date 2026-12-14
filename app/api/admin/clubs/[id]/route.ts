/**
 * app/api/admin/clubs/[id]/route.ts
 *
 * PATCH → the admin changes one club. Body (any one or more):
 *   { is_active }                 old shape: true = active, false = inactive
 *   { status, reason? }           active | inactive | pending_approval |
 *                                 under_review | suspended | archived
 *                                 (suspended / archived / under review need
 *                                 a reason)
 *   { profile: { name, about, avatar_url, cover_url, category,
 *                established, president } }
 *   { faculty_coordinator_id, faculty_coordinator? }
 *                                 assign (or clear with null) the faculty
 *                                 account that supervises the club
 *
 * Only an active club is public and can sign in: is_active and the owner's
 * login follow the status. Nothing is deleted. Every change is written to
 * the audit log with its old and new value.
 */

import { z } from "zod";
import { audit } from "@/lib/audit/log";
import logger from "@/lib/logger";
import { requireAdmin } from "@/lib/auth/require-admin";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { eventIdSchema } from "@/lib/api/schemas";
import {
  CLUB_STATUSES,
  CLUB_STATUS_NEEDS_REASON,
  clubStatusOf,
  type ClubStatus,
} from "@/lib/admin/governance";
import {
  CLUB_CATEGORIES,
  normalizeClubPage,
  safeUrl,
} from "@/lib/clubs/page-settings";
import {
  badRequest,
  notFound,
  ok,
  serverError,
  validationError,
} from "@/lib/api/response";

type RouteContext = { params: Promise<{ id: string }> };

const urlish = z
  .string()
  .trim()
  .max(500)
  .refine((v) => v === "" || safeUrl(v) !== "", "Use an https:// link");

const patchSchema = z
  .strictObject({
    is_active: z.boolean().optional(),
    status: z.enum(CLUB_STATUSES).optional(),
    reason: z.string().trim().max(500).optional(),
    profile: z
      .strictObject({
        name: z.string().trim().min(2).max(80).optional(),
        about: z.string().trim().max(500).optional(),
        avatar_url: urlish.optional(),
        cover_url: urlish.optional(),
        category: z.enum([...CLUB_CATEGORIES, ""]).optional(),
        established: z
          .string()
          .trim()
          .regex(/^(\d{4})?$/, "Use a four-digit year")
          .optional(),
        president: z.string().trim().max(80).optional(),
      })
      .optional(),
    faculty_coordinator_id: z.uuid().nullable().optional(),
    faculty_coordinator: z.string().trim().max(120).optional(),
  })
  .refine(
    (b) =>
      b.is_active !== undefined ||
      b.status !== undefined ||
      b.profile !== undefined ||
      b.faculty_coordinator_id !== undefined,
    "Nothing to change"
  );

export async function PATCH(req: Request, { params }: RouteContext) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;
  const actor = { ...guard.admin, role: "admin" };

  const { id } = await params;
  if (!eventIdSchema.safeParse(id).success)
    return badRequest("Invalid club id");

  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return validationError(parsed.error.issues);
  const body = parsed.data;

  const { data: club, error: loadErr } = await supabaseAdmin
    .from("clubs")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (loadErr) {
    logger.error("[admin/clubs] load error:", loadErr.message);
    return serverError("Could not update the club");
  }
  if (!club) return notFound("Club not found");

  const now = new Date().toISOString();
  const update: Record<string, unknown> = {};
  const changes: Record<string, { before: unknown; after: unknown }> = {};

  // ── Status ───────────────────────────────────────────────────────────────
  const before = clubStatusOf(club);
  const next: ClubStatus | undefined =
    body.status ??
    (body.is_active === undefined
      ? undefined
      : body.is_active
        ? "active"
        : "inactive");
  if (next && next !== before) {
    if (CLUB_STATUS_NEEDS_REASON.includes(next) && !body.reason)
      return badRequest("Give a reason for this status");
    update.is_active = next === "active";
    // Before the migration only is_active exists; keep working with it.
    if ("status" in club) {
      update.status = next;
      update.status_reason = body.reason || null;
      update.status_changed_at = now;
    } else if (next !== "active" && next !== "inactive") {
      return badRequest(
        "Run the admin governance migration to use this status"
      );
    }
    changes.status = { before, after: next };
  }

  // ── Profile ──────────────────────────────────────────────────────────────
  if (body.profile) {
    const p = body.profile;
    if (p.name !== undefined && p.name !== club.name) {
      const { data: clash } = await supabaseAdmin
        .from("clubs")
        .select("id")
        .ilike("name", p.name)
        .neq("id", id)
        .limit(1);
      if (clash?.length)
        return badRequest("A club with this name already exists");
      update.name = p.name;
      changes.name = { before: club.name, after: p.name };
    }
    if (p.about !== undefined && p.about !== (club.about ?? "")) {
      update.about = p.about || null;
      changes.about = { before: club.about, after: p.about };
    }
    if (
      p.avatar_url !== undefined &&
      p.avatar_url !== (club.avatar_url ?? "")
    ) {
      update.avatar_url = p.avatar_url || null;
      changes.logo = { before: club.avatar_url, after: p.avatar_url };
    }
    const page = normalizeClubPage(club.page, false);
    let pageChanged = false;
    for (const k of [
      "cover_url",
      "category",
      "established",
      "president",
    ] as const) {
      const v = p[k];
      if (v !== undefined && v !== page[k]) {
        changes[k] = { before: page[k], after: v };
        (page as Record<string, unknown>)[k] = v;
        pageChanged = true;
      }
    }
    if (pageChanged) update.page = page;
  }

  // ── Faculty coordinator ──────────────────────────────────────────────────
  if (body.faculty_coordinator_id !== undefined) {
    if (!("faculty_coordinator_id" in club))
      return badRequest("Run the admin governance migration to assign faculty");
    let name: string | null = null;
    if (body.faculty_coordinator_id) {
      const { data: fac } = await supabaseAdmin
        .from("users")
        .select("id, role, full_name, email, is_active")
        .eq("id", body.faculty_coordinator_id)
        .maybeSingle();
      if (!fac || fac.role !== "faculty")
        return badRequest("Pick a faculty account");
      if (fac.is_active === false)
        return badRequest("That faculty account is blocked");
      name = body.faculty_coordinator || fac.full_name || fac.email;
    }
    if (body.faculty_coordinator_id !== club.faculty_coordinator_id) {
      update.faculty_coordinator_id = body.faculty_coordinator_id;
      update.faculty_coordinator = name;
      changes.faculty_coordinator = {
        before: club.faculty_coordinator,
        after: name,
      };
    }
  }

  if (!Object.keys(update).length) return ok({ club: { id, unchanged: true } });

  const { error } = await supabaseAdmin
    .from("clubs")
    .update({ ...update, updated_at: now })
    .eq("id", id);
  if (error) {
    logger.error("[admin/clubs] update error:", error.message);
    return serverError("Could not update the club");
  }

  // The owner's login follows the club. Never touch an admin account here.
  if (
    "is_active" in update &&
    club.owner_id &&
    club.owner_id !== guard.admin.id
  ) {
    const { error: userErr } = await supabaseAdmin
      .from("users")
      .update({ is_active: update.is_active, updated_at: now })
      .eq("id", club.owner_id)
      .neq("role", "admin");
    if (userErr) {
      logger.error("[admin/clubs] owner login update error:", userErr.message);
      return serverError("Club updated, but its login could not be changed");
    }
  }

  const action = changes.status
    ? `club.status.${changes.status.after}`
    : changes.faculty_coordinator && Object.keys(changes).length === 1
      ? "club.faculty_assign"
      : "club.update";
  await audit({
    actor,
    action,
    entity: "club",
    entityId: id,
    details: {
      name: (update.name as string) ?? club.name,
      ...(body.reason ? { reason: body.reason } : {}),
      changes,
    },
  });
  return ok({ club: { id, ...update } });
}
