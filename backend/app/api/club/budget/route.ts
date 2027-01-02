/**
 * app/api/club/budget/route.ts
 *
 * The signed-in club's money for a semester.
 *   GET ?semester=odd-2026 → { available, allocation, requests, expenses }
 *   POST { kind: "request", ...budgetRequestSchema }   ask for money
 *   POST { kind: "expense", ...expenseSchema }         add a bill against
 *                                                      an approved request
 *   PATCH ?id=<request> { action: "withdraw" }         pull back a pending one
 * The admin decides in /api/admin/budget.
 */

import logger from "@/lib/logger";
import { requireClub } from "@/lib/auth/require-club";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { readAll } from "@/lib/supabase/read-all";
import { isMissing } from "@/lib/auth/require-staff";
import { semesterOf } from "@/lib/admin/governance";
import {
  EXPENSE_COLS,
  REQUEST_COLS,
  SEMESTER_KEY,
  budgetRequestSchema,
  expenseSchema,
} from "@/lib/admin/budget";
import { eventIdSchema } from "@/lib/api/schemas";
import {
  badRequest,
  conflict,
  created,
  notFound,
  ok,
  serverError,
  validationError,
} from "@/lib/api/response";

export async function GET(req: Request) {
  const guard = await requireClub();
  if (guard.error) return guard.error;
  const semester =
    new URL(req.url).searchParams.get("semester") || semesterOf(new Date());
  if (!SEMESTER_KEY.safeParse(semester).success)
    return badRequest("Invalid semester");
  const clubId = guard.club.id;

  const [alloc, requests, expenses] = await Promise.all([
    supabaseAdmin
      .from("club_budgets")
      .select("allocated, note, updated_at")
      .eq("club_id", clubId)
      .eq("semester", semester)
      .maybeSingle(),
    supabaseAdmin
      .from("budget_requests")
      .select(REQUEST_COLS)
      .eq("club_id", clubId)
      .eq("semester", semester)
      .order("created_at", { ascending: false }),
    readAll((from, to) =>
      supabaseAdmin
        .from("budget_expenses")
        .select(EXPENSE_COLS)
        .eq("club_id", clubId)
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to)
    ),
  ]);
  const err = alloc.error ?? requests.error ?? expenses.error;
  if (err) {
    if (isMissing(err.code))
      return ok({
        available: false,
        allocation: null,
        requests: [],
        expenses: [],
      });
    logger.error("[club/budget]", err.message);
    return serverError("Could not load the budget");
  }
  const ids = new Set((requests.data ?? []).map((r) => r.id));
  return ok({
    available: true,
    semester,
    allocation: alloc.data,
    requests: requests.data ?? [],
    expenses: (expenses.data ?? []).filter((x) => ids.has(x.request_id)),
  });
}

export async function POST(req: Request) {
  const guard = await requireClub();
  if (guard.error) return guard.error;
  const clubId = guard.club.id;
  const body = (await req.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  const { kind, ...rest } = body ?? {};

  if (kind === "request") {
    const parsed = budgetRequestSchema.safeParse(rest);
    if (!parsed.success) return validationError(parsed.error.issues);
    const b = parsed.data;
    if (b.event_id) {
      const { data: ev } = await supabaseAdmin
        .from("events")
        .select("id")
        .eq("id", b.event_id)
        .eq("club_id", clubId)
        .maybeSingle();
      if (!ev) return badRequest("Pick one of your own events");
    }
    const { data, error } = await supabaseAdmin
      .from("budget_requests")
      .insert({
        ...b,
        club_id: clubId,
        history: [
          {
            at: new Date().toISOString(),
            by: clubId,
            by_name: guard.club.email,
            action: "submitted",
            amount: b.amount_requested,
          },
        ],
      })
      .select(REQUEST_COLS)
      .single();
    if (error) {
      if (isMissing(error.code))
        return badRequest("Budgets are not set up yet");
      logger.error("[club/budget] insert:", error.message);
      return serverError("Could not send the request");
    }
    return created({ request: data });
  }

  if (kind === "expense") {
    const parsed = expenseSchema.safeParse(rest);
    if (!parsed.success) return validationError(parsed.error.issues);
    const b = parsed.data;
    const { data: r } = await supabaseAdmin
      .from("budget_requests")
      .select("id, status, amount_approved")
      .eq("id", b.request_id)
      .eq("club_id", clubId)
      .maybeSingle();
    if (!r) return notFound("Request not found");
    if (r.status !== "approved" && r.status !== "partial")
      return conflict("Bills can be added only to approved requests");
    const { data, error } = await supabaseAdmin
      .from("budget_expenses")
      .insert({ ...b, club_id: clubId })
      .select(EXPENSE_COLS)
      .single();
    if (error) {
      logger.error("[club/budget] expense:", error.message);
      return serverError("Could not add the bill");
    }
    return created({ expense: data });
  }
  return badRequest("Unknown kind");
}

export async function PATCH(req: Request) {
  const guard = await requireClub();
  if (guard.error) return guard.error;
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!eventIdSchema.safeParse(id).success)
    return badRequest("Invalid request");
  const body = await req.json().catch(() => null);
  if (body?.action !== "withdraw") return badRequest("Unknown action");

  const { data, error } = await supabaseAdmin
    .from("budget_requests")
    .update({ status: "withdrawn", updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("club_id", guard.club.id)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();
  if (error) return serverError("Could not withdraw");
  if (!data) return conflict("Only a pending request can be withdrawn");
  return ok({ id });
}
