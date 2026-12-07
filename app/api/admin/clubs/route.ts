/**
 * app/api/admin/clubs/route.ts
 *
 * GET  → every club (removed ones too) with its owner's login state.
 * POST → the admin creates a club and its club login. Clubs can no longer
 *        sign themselves up; this is the only way a club account is made.
 *
 * Shape follows the rest of the app: clubs.id = clubs.owner_id = users.id.
 */

import { audit } from "@/lib/audit/log";
import logger from "@/lib/logger";
import { requireAdmin } from "@/lib/auth/require-admin";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { adminCreateClubSchema } from "@/lib/api/schemas";
import { hashPassword } from "@/lib/auth/password";
import { googleSubToUuid } from "@/lib/utils/id";
import {
  badRequest,
  conflict,
  created,
  ok,
  serverError,
  validationError,
} from "@/lib/api/response";

export const runtime = "nodejs";

export interface AdminClub {
  id: string;
  name: string | null;
  email: string | null;
  about: string | null;
  avatar_url: string | null;
  owner_id: string | null;
  is_active: boolean;
  created_at: string;
  owner: { email: string; full_name: string | null; is_active: boolean } | null;
}

export async function GET() {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;

  const { data: clubs, error } = await supabaseAdmin
    .from("clubs")
    .select("*")
    .order("name", { ascending: true });
  if (error) {
    logger.error("[admin/clubs] list error:", error.message);
    return serverError("Could not load clubs");
  }

  const ownerIds = [
    ...new Set((clubs ?? []).map((c) => c.owner_id).filter(Boolean)),
  ];
  const owners = new Map<string, AdminClub["owner"]>();
  if (ownerIds.length) {
    const { data: users, error: usersErr } = await supabaseAdmin
      .from("users")
      .select("*")
      .in("id", ownerIds);
    if (usersErr) {
      logger.error("[admin/clubs] owners error:", usersErr.message);
      return serverError("Could not load clubs");
    }
    for (const u of users ?? []) {
      owners.set(u.id, {
        email: u.email,
        full_name: u.full_name ?? null,
        is_active: u.is_active !== false,
      });
    }
  }

  const result: AdminClub[] = (clubs ?? []).map((c) => ({
    id: c.id,
    name: c.name ?? null,
    email: c.email ?? null,
    about: c.about ?? null,
    avatar_url: c.avatar_url ?? null,
    owner_id: c.owner_id ?? null,
    is_active: c.is_active !== false,
    created_at: c.created_at,
    owner: c.owner_id ? (owners.get(c.owner_id) ?? null) : null,
  }));
  return ok({ clubs: result });
}

export async function POST(req: Request) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;

  const body = await req.json().catch(() => null);
  const parsed = adminCreateClubSchema.safeParse(body ?? {});
  if (!parsed.success) return validationError(parsed.error.issues);
  const { name, email, password, about } = parsed.data;
  const now = new Date().toISOString();

  // ── 1. Find or create the club's login ───────────────────────────────────
  const { data: existing, error: findErr } = await supabaseAdmin
    .from("users")
    .select("id, role, password_hash")
    .eq("email", email)
    .maybeSingle();
  if (findErr) {
    logger.error("[admin/clubs] user lookup error:", findErr.message);
    return serverError("Could not create the club");
  }

  if (existing?.role === "admin") {
    return badRequest("That email belongs to an admin account");
  }

  let userId: string;
  if (existing) {
    userId = existing.id;
    if (!password && !existing.password_hash) {
      return badRequest(
        "This account has no password yet. Set one for the club login."
      );
    }
    const update: Record<string, unknown> = { role: "club", updated_at: now };
    if (password) update.password_hash = await hashPassword(password);
    const { error } = await supabaseAdmin
      .from("users")
      .update(update)
      .eq("id", userId);
    if (error) {
      logger.error("[admin/clubs] promote user error:", error.message);
      return serverError("Could not create the club");
    }
  } else {
    if (!password) return badRequest("A password is required for a new login");
    userId = googleSubToUuid(email);
    const { error } = await supabaseAdmin.from("users").insert({
      id: userId,
      email,
      full_name: name,
      role: "club",
      password_hash: await hashPassword(password),
      created_at: now,
      updated_at: now,
    });
    if (error) {
      if (error.code === "23505") {
        return conflict("An account with this email was just created");
      }
      logger.error("[admin/clubs] insert user error:", error.message);
      return serverError("Could not create the club");
    }
  }

  // ── 2. Club row (one per owner) ──────────────────────────────────────────
  const { data: clash } = await supabaseAdmin
    .from("clubs")
    .select("id")
    .ilike("name", name)
    .neq("id", userId)
    .limit(1);
  if (clash?.length) return conflict("A club with this name already exists");

  const { data: club, error: clubErr } = await supabaseAdmin
    .from("clubs")
    .upsert(
      {
        id: userId,
        owner_id: userId,
        name,
        email,
        ...(about ? { about } : {}),
        updated_at: now,
      },
      { onConflict: "id" }
    )
    .select("id, name")
    .single();
  if (clubErr) {
    logger.error("[admin/clubs] upsert club error:", clubErr.message);
    return serverError("Login created, but the club row failed. Try again.");
  }

  await audit({
    actor: { ...guard.admin, role: "admin" },
    action: "club.create",
    entity: "club",
    entityId: club.id,
    details: { name },
  });
  return created({ club });
}
