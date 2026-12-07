/**
 * app/api/me/route.ts
 *
 * Profile management API endpoints for the authenticated user. Provides GET to retrieve
 * user profile information from Supabase, and PATCH to validate and update user contact details
 * and display information.
 */

import logger from "@/lib/logger";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { NextResponse } from "next/server";
import { patchMeSchema } from "@/lib/api/schemas";
import {
  ok,
  serverError,
  unauthorized,
  validationError,
} from "@/lib/api/response";

export async function GET() {
  // ── 1. Authentication ──────────────────────────────────────────────────────
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) return unauthorized("Not authenticated");

  // ── 2. Fetch user profile ──────────────────────────────────────────────────
  const supabase = supabaseAdmin;
  const { data, error } = await supabase
    .from("users")
    .select(
      "id, email, first_name, last_name, phone_number, full_name, avatar_url, role, is_active, section"
    )
    .eq("email", session.user.email)
    .maybeSingle();

  if (error) {
    logger.error("[/api/me] GET error:", error.message);
    return serverError("DB error");
  }

  if (data?.is_active === false) {
    return NextResponse.json(
      { error: "This account is blocked. Contact the college admin." },
      { status: 403 }
    );
  }
  return ok({ user: data });
}

export async function PATCH(req: Request) {
  // ── 1. Authentication ──────────────────────────────────────────────────────
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) return unauthorized("Not authenticated");

  // ── 2. Parse + validate JSON body with Zod ────────────────────────────────
  const body = await req.json().catch(() => ({}));
  const parsed = patchMeSchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error.issues);

  const { first_name, last_name, phone_number } = parsed.data;

  // ── 3. Update user row ─────────────────────────────────────────────────────
  const supabase = supabaseAdmin;
  const { error } = await supabase
    .from("users")
    .update({
      first_name: first_name ?? null,
      last_name: last_name ?? null,
      phone_number: phone_number ?? null,
      updated_at: new Date().toISOString(),
    })
    .eq("email", session.user.email);

  if (error) {
    logger.error("[/api/me] PATCH error:", error.message);
    return serverError("Update failed");
  }

  return ok({ success: true });
}
