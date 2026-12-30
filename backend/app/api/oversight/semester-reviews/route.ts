/**
 * app/api/oversight/semester-reviews/route.ts
 *
 * GET ?semester=odd-2026 → { available, semester, rows }
 *   one row per club the caller oversees: its report (or "not_started")
 *   plus the live facts, so missing submissions are easy to chase.
 * PATCH { id, action: approve | request_changes | remark, remarks? }
 *   admin decides; a faculty coordinator may add remarks to their clubs'
 *   reports. request_changes needs remarks. History is appended.
 */

import { z } from "zod";
import { audit } from "@/lib/audit/log";
import logger from "@/lib/logger";
import { isMissing, requireStaff, staffCanSee } from "@/lib/auth/require-staff";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { factsFor } from "@/lib/admin/club-facts";
import { semesterOf } from "@/lib/admin/governance";
import { SEMESTER_KEY } from "@/lib/admin/budget";
import { REVIEW_COLS } from "@/lib/admin/semester-review";
import {
  badRequest,
  conflict,
  forbidden,
  notFound,
  ok,
  serverError,
  validationError,
} from "@/lib/api/response";

export async function GET(req: Request) {
  const guard = await requireStaff();
  if (guard.error) return guard.error;
  const semester =
    new URL(req.url).searchParams.get("semester") || semesterOf(new Date());
  if (!SEMESTER_KEY.safeParse(semester).success)
    return badRequest("Invalid semester");

  const [f, reviews] = await Promise.all([
    factsFor(guard.staff, semester),
    (() => {
      let q = supabaseAdmin
        .from("semester_reviews")
        .select(REVIEW_COLS)
        .eq("semester", semester);
      if (guard.staff.clubIds) q = q.in("club_id", guard.staff.clubIds);
      return q;
    })(),
  ]);
  if ("error" in f) {
    logger.error("[semester-reviews] facts:", f.error);
    return serverError("Could not load reports");
  }
  if (reviews.error) {
    if (isMissing(reviews.error.code))
      return ok({ available: false, semester, rows: [] });
    return serverError("Could not load reports");
  }
  const byClub = new Map(
    (reviews.data ?? []).map((r) => [r.club_id as string, r])
  );
  const rows = f.facts.map((x) => ({
    club_id: x.club_id,
    name: x.name,
    facts: x,
    review: byClub.get(x.club_id) ?? null,
    status: (byClub.get(x.club_id)?.status as string) ?? "not_started",
  }));
  return ok({ available: true, semester, rows });
}

const schema = z.strictObject({
  id: z.uuid(),
  action: z.enum(["approve", "request_changes", "remark"]),
  remarks: z.string().trim().max(2000).optional(),
});

export async function PATCH(req: Request) {
  const guard = await requireStaff();
  if (guard.error) return guard.error;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return validationError(parsed.error.issues);
  const { id, action, remarks } = parsed.data;
  if (!guard.staff.isAdmin && action !== "remark")
    return forbidden("Only the college admin can approve or send back reports");
  if ((action === "request_changes" || action === "remark") && !remarks)
    return badRequest("Write your remarks");

  const { data: cur } = await supabaseAdmin
    .from("semester_reviews")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (!cur) return notFound("Report not found");
  if (!staffCanSee(guard.staff, cur.club_id))
    return forbidden("Not one of your clubs");
  if (action !== "remark" && cur.status !== "submitted")
    return conflict("Only a submitted report can be decided");

  const now = new Date().toISOString();
  const status =
    action === "approve"
      ? "approved"
      : action === "request_changes"
        ? "changes_requested"
        : cur.status;
  const { data, error } = await supabaseAdmin
    .from("semester_reviews")
    .update({
      status,
      remarks: remarks ?? cur.remarks,
      ...(action === "remark"
        ? {}
        : { reviewed_by: guard.staff.actor.id, reviewed_at: now }),
      updated_at: now,
      history: [
        ...((cur.history as unknown[]) ?? []),
        {
          at: now,
          by: guard.staff.actor.email,
          role: guard.staff.actor.role,
          action,
          remarks: remarks ?? null,
        },
      ],
    })
    .eq("id", id)
    .eq("status", cur.status)
    .select(REVIEW_COLS)
    .maybeSingle();
  if (error) return serverError("Could not save");
  if (!data) return conflict("Someone else changed this report first");
  await audit({
    actor: guard.staff.actor,
    action: `semester_review.${action}`,
    entity: "club",
    entityId: cur.club_id,
    details: {
      semester: cur.semester,
      remarks: remarks ?? null,
      ...(status !== cur.status
        ? { changes: { status: { before: cur.status, after: status } } }
        : {}),
    },
  });
  return ok({ review: data });
}
