/**
 * app/api/club/semester-review/route.ts
 *
 * The signed-in club's report for one semester.
 *   GET ?semester=odd-2026 → { available, review | null, facts }
 *       facts: the numbers EMS already holds for the semester (events,
 *       participants, check-ins, budget…), shown live until submission
 *   PUT  reviewDraftSchema      save the draft (not while submitted/approved)
 *   POST { semester }           submit: freezes facts into snapshot
 * The admin approves or asks for changes in /api/oversight/semester-reviews.
 */

import logger from "@/lib/logger";
import { requireClub } from "@/lib/auth/require-club";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { isMissing } from "@/lib/auth/require-staff";
import { factsFor } from "@/lib/admin/club-facts";
import { semesterOf } from "@/lib/admin/governance";
import { SEMESTER_KEY } from "@/lib/admin/budget";
import {
  REQUIRED,
  REVIEW_COLS,
  reviewDraftSchema,
} from "@/lib/admin/semester-review";
import {
  badRequest,
  conflict,
  ok,
  serverError,
  validationError,
} from "@/lib/api/response";

async function facts(clubId: string, semester: string) {
  const r = await factsFor({ clubIds: [clubId] }, semester);
  return "error" in r ? null : (r.facts[0] ?? null);
}

export async function GET(req: Request) {
  const guard = await requireClub();
  if (guard.error) return guard.error;
  const semester =
    new URL(req.url).searchParams.get("semester") || semesterOf(new Date());
  if (!SEMESTER_KEY.safeParse(semester).success)
    return badRequest("Invalid semester");

  const [{ data, error }, f] = await Promise.all([
    supabaseAdmin
      .from("semester_reviews")
      .select(REVIEW_COLS)
      .eq("club_id", guard.club.id)
      .eq("semester", semester)
      .maybeSingle(),
    facts(guard.club.id, semester),
  ]);
  if (error) {
    if (isMissing(error.code))
      return ok({ available: false, review: null, facts: f });
    logger.error("[club/semester-review]", error.message);
    return serverError("Could not load the report");
  }
  return ok({ available: true, semester, review: data, facts: f });
}

export async function PUT(req: Request) {
  const guard = await requireClub();
  if (guard.error) return guard.error;
  const parsed = reviewDraftSchema.safeParse(
    await req.json().catch(() => null)
  );
  if (!parsed.success) return validationError(parsed.error.issues);
  const b = parsed.data;

  const { data: cur } = await supabaseAdmin
    .from("semester_reviews")
    .select("id, status")
    .eq("club_id", guard.club.id)
    .eq("semester", b.semester)
    .maybeSingle();
  if (cur && (cur.status === "submitted" || cur.status === "approved"))
    return conflict("This report is already submitted");

  const now = new Date().toISOString();
  const { data, error } = await supabaseAdmin
    .from("semester_reviews")
    .upsert(
      {
        ...b,
        club_id: guard.club.id,
        status: cur?.status ?? "draft",
        updated_at: now,
      },
      { onConflict: "club_id,semester" }
    )
    .select(REVIEW_COLS)
    .single();
  if (error) {
    if (isMissing(error.code))
      return badRequest("Semester reviews are not set up yet");
    logger.error("[club/semester-review] save:", error.message);
    return serverError("Could not save");
  }
  return ok({ review: data });
}

export async function POST(req: Request) {
  const guard = await requireClub();
  if (guard.error) return guard.error;
  const body = await req.json().catch(() => null);
  const sem = SEMESTER_KEY.safeParse(body?.semester);
  if (!sem.success) return badRequest("Invalid semester");

  const { data: cur } = await supabaseAdmin
    .from("semester_reviews")
    .select("*")
    .eq("club_id", guard.club.id)
    .eq("semester", sem.data)
    .maybeSingle();
  if (!cur) return badRequest("Save the report first");
  if (cur.status === "submitted" || cur.status === "approved")
    return conflict("Already submitted");
  const missing = REQUIRED.filter((k) => !String(cur[k] ?? "").trim());
  if (missing.length)
    return badRequest(
      `Fill in: ${missing.map((k) => k.replace(/_/g, " ")).join(", ")}`
    );

  const now = new Date().toISOString();
  const snapshot = await facts(guard.club.id, sem.data);
  const { data, error } = await supabaseAdmin
    .from("semester_reviews")
    .update({
      status: "submitted",
      snapshot: snapshot ?? {},
      submitted_at: now,
      updated_at: now,
      history: [
        ...((cur.history as unknown[]) ?? []),
        { at: now, by: guard.club.email, action: "submitted" },
      ],
    })
    .eq("id", cur.id)
    .in("status", ["draft", "changes_requested"])
    .select(REVIEW_COLS)
    .maybeSingle();
  if (error) return serverError("Could not submit");
  if (!data) return conflict("Already submitted");
  return ok({ review: data });
}
