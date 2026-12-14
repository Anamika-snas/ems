/**
 * lib/admin/create-club.ts  (server only)
 *
 * Make a club and its login: used by "Add club" and by approving a club
 * request. clubs.id = clubs.owner_id = users.id, as everywhere else.
 * Returns the new club, or an error response to send back as is.
 */

import type { NextResponse } from "next/server";
import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { hashPassword } from "@/lib/auth/password";
import { googleSubToUuid } from "@/lib/utils/id";
import {
  badRequest,
  conflict,
  serverError,
  type ApiErrorBody,
} from "@/lib/api/response";

export type NewClub = {
  name: string;
  email: string;
  password?: string;
  about?: string;
};

export async function createClubAccount(
  input: NewClub
): Promise<
  | { club: { id: string; name: string }; error?: undefined }
  | { club?: undefined; error: NextResponse<ApiErrorBody> }
> {
  const { name, email, password, about } = input;
  const now = new Date().toISOString();
  const fail = (e: NextResponse<ApiErrorBody>) => ({ error: e });

  // ── 1. Find or create the club's login ───────────────────────────────────
  const { data: existing, error: findErr } = await supabaseAdmin
    .from("users")
    .select("id, role, password_hash")
    .eq("email", email)
    .maybeSingle();
  if (findErr) {
    logger.error("[admin/clubs] user lookup error:", findErr.message);
    return fail(serverError("Could not create the club"));
  }

  if (existing?.role === "admin") {
    return fail(badRequest("That email belongs to an admin account"));
  }

  let userId: string;
  if (existing) {
    userId = existing.id;
    if (!password && !existing.password_hash) {
      return fail(
        badRequest(
          "This account has no password yet. Set one for the club login."
        )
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
      return fail(serverError("Could not create the club"));
    }
  } else {
    if (!password)
      return fail(badRequest("A password is required for a new login"));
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
        return fail(conflict("An account with this email was just created"));
      }
      logger.error("[admin/clubs] insert user error:", error.message);
      return fail(serverError("Could not create the club"));
    }
  }

  // ── 2. Club row (one per owner) ──────────────────────────────────────────
  const { data: clash } = await supabaseAdmin
    .from("clubs")
    .select("id")
    .ilike("name", name)
    .neq("id", userId)
    .limit(1);
  if (clash?.length)
    return fail(conflict("A club with this name already exists"));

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
    return fail(
      serverError("Login created, but the club row failed. Try again.")
    );
  }

  return { club };
}
