/**
 * app/api/admin/suggestions/route.ts
 *
 * Event ideas from students, for the college admin only.
 *   GET   → { available, suggestions }
 *   PATCH { id, status: under_review | accepted | rejected, note? }
 *         a rejection needs a reason; the student is told either way
 */

import logger from "@/lib/logger";
import { audit } from "@/lib/audit/log";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/auth/require-admin";
import { isMissing } from "@/lib/auth/require-staff";
import { notifyUsers } from "@/lib/notifications";
import {
  reviewSuggestionSchema,
  SUGGESTION_STATUS,
} from "@/lib/student/schemas";
import { conflict, ok, serverError, validationError } from "@/lib/api/response";

export async function GET() {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;
  const { data, error } = await supabaseAdmin
    .from("event_suggestions")
    .select(
      "id, kind, title, description, status, review_note, reviewed_at, created_at, user_name, user_email"
    )
    .order("created_at", { ascending: false })
    .limit(1000);
  if (error) {
    if (isMissing(error.code)) return ok({ available: false, suggestions: [] });
    logger.error("[admin/suggestions]", error.message);
    return serverError("Could not load suggestions");
  }
  return ok({ available: true, suggestions: data ?? [] });
}

export async function PATCH(req: Request) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;
  const parsed = reviewSuggestionSchema.safeParse(
    await req.json().catch(() => null)
  );
  if (!parsed.success) return validationError(parsed.error.issues);
  const { id, status, note } = parsed.data;

  // Accepted and rejected are final; only waiting ideas can change.
  const { data, error } = await supabaseAdmin
    .from("event_suggestions")
    .update({
      status,
      review_note: note || null,
      reviewed_by: guard.admin.id,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", id)
    .in("status", ["submitted", "under_review"])
    .select("id, user_id, title")
    .maybeSingle();
  if (error) {
    logger.error("[admin/suggestions] decide:", error.message);
    return serverError("Could not save the decision");
  }
  if (!data) return conflict("This suggestion is missing or already decided.");

  await notifyUsers([data.user_id], {
    kind: "suggestion",
    title: `${SUGGESTION_STATUS[status]}: ${data.title}`,
    body: note ?? "",
    href: "/suggest",
    dedupe_key: `suggestion:${id}:${status}`,
  });
  await audit({
    actor: { ...guard.admin, role: "admin" },
    action: `suggestion.${status}`,
    entity: "suggestion",
    entityId: id,
    details: { title: data.title, note: note ?? null },
  });
  return ok({ id, status });
}
