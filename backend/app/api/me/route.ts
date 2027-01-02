/**
 * app/api/me/route.ts
 *
 * Profile management API endpoints for the authenticated user. Provides GET to retrieve
 * user profile information from Supabase, and PATCH to validate and update user contact details
 * and display information.
 */

import logger from "@/lib/logger";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { NextResponse } from "next/server";
import { patchMeSchema } from "@/lib/api/schemas";
import { loadStudentProfile } from "@/lib/college/student-profile";
import { toActorRole } from "@/lib/auth/actor";
import {
  ok,
  serverError,
  SIGNED_OUT,
  unauthorized,
  validationError,
} from "@/lib/api/response";

export async function GET() {
  // ── 1. Authentication ──────────────────────────────────────────────────────
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) return unauthorized(SIGNED_OUT);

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
  // Students also get their college details (roll, branch, year, department),
  // worked out from the college email so they can't be typed in wrongly.
  let college = null;
  if (data && toActorRole(data.role) === "student") {
    college = await loadStudentProfile(data.email)
      .then((p) => ({
        roll_no: p.roll_no,
        branch: p.branch,
        year_of_study: p.year_of_study,
        department: p.department,
        section: p.section,
      }))
      .catch((e) => {
        logger.warn("[/api/me] college details failed:", e);
        return null;
      });
  }
  return ok({ user: data, college });
}

export async function PATCH(req: Request) {
  // ── 1. Authentication ──────────────────────────────────────────────────────
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) return unauthorized(SIGNED_OUT);

  // ── 2. Parse + validate JSON body with Zod ────────────────────────────────
  const body = await req.json().catch(() => ({}));
  const parsed = patchMeSchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error.issues);

  const { first_name, last_name, phone_number, section } = parsed.data;

  // ── 3. Update user row ─────────────────────────────────────────────────────
  const supabase = supabaseAdmin;
  // Passes, teams and certificates read full_name, so a student's saved name
  // goes there too. A club's full_name is the club's own name: left alone.
  const renamed = first_name !== undefined || last_name !== undefined;
  const { data: who } = renamed
    ? await supabase
        .from("users")
        .select("role, first_name, last_name")
        .eq("email", session.user.email)
        .maybeSingle()
    : { data: null };
  const full = [
    first_name !== undefined ? first_name : who?.first_name,
    last_name !== undefined ? last_name : who?.last_name,
  ]
    .filter(Boolean)
    .join(" ");
  const { error } = await supabase
    .from("users")
    .update({
      // Only what was sent changes; a missing field keeps its value.
      ...(full && who && toActorRole(who.role) === "student"
        ? { full_name: full }
        : {}),
      ...(first_name !== undefined ? { first_name } : {}),
      ...(last_name !== undefined ? { last_name } : {}),
      ...(phone_number !== undefined
        ? { phone_number: phone_number || null }
        : {}),
      ...(section !== undefined
        ? { section: section ? section.toUpperCase() : null }
        : {}),
      updated_at: new Date().toISOString(),
    })
    .eq("email", session.user.email);

  if (error) {
    logger.error("[/api/me] PATCH error:", error.message);
    return serverError("Update failed");
  }

  return ok({ success: true });
}
