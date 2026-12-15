/**
 * app/api/suggestions/route.ts
 *
 * Students suggest events to the college.
 *   GET  → { available, suggestions }  the caller's own, with status
 *   POST { kind, title, description }  at most 5 waiting per student
 * The admin decides in /api/admin/suggestions.
 */

import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireStudent } from "@/lib/auth/require-student";
import { isMissing } from "@/lib/auth/require-staff";
import { loadStudentProfile } from "@/lib/college/student-profile";
import { suggestionSchema } from "@/lib/student/schemas";
import {
  conflict,
  created,
  ok,
  serverError,
  validationError,
} from "@/lib/api/response";

const COLUMNS =
  "id, kind, title, description, status, review_note, reviewed_at, created_at";
const MAX_WAITING = 5;

export async function GET() {
  const guard = await requireStudent();
  if (guard.error) return guard.error;
  const { data, error } = await supabaseAdmin
    .from("event_suggestions")
    .select(COLUMNS)
    .eq("user_id", guard.student.id)
    .order("created_at", { ascending: false });
  if (error) {
    if (isMissing(error.code)) return ok({ available: false, suggestions: [] });
    logger.error("[suggestions]", error.message);
    return serverError("Could not load your suggestions");
  }
  return ok({ available: true, suggestions: data ?? [] });
}

export async function POST(req: Request) {
  const guard = await requireStudent();
  if (guard.error) return guard.error;
  const parsed = suggestionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return validationError(parsed.error.issues);

  const { count } = await supabaseAdmin
    .from("event_suggestions")
    .select("id", { count: "exact", head: true })
    .eq("user_id", guard.student.id)
    .in("status", ["submitted", "under_review"]);
  if ((count ?? 0) >= MAX_WAITING)
    return conflict(
      `You have ${MAX_WAITING} suggestions waiting. Wait for a decision first.`
    );
  const p = await loadStudentProfile(guard.student.email);
  const { data, error } = await supabaseAdmin
    .from("event_suggestions")
    .insert({
      ...parsed.data,
      user_id: guard.student.id,
      user_email: guard.student.email,
      user_name: p.name,
    })
    .select(COLUMNS)
    .single();
  if (error) {
    logger.error("[suggestions] insert:", error.message);
    return serverError("Could not send your suggestion");
  }
  return created({ suggestion: data });
}
