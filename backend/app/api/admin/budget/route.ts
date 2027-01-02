/**
 * app/api/admin/budget/route.ts
 *
 * The college budget for one semester.
 *   GET ?semester=odd-2026 → {
 *     available, semester,
 *     summary: { allocated, approved, pending, pending_count, spent, remaining },
 *     clubs:   [{ club_id, name, allocated, approved, pending, spent, remaining }],
 *     requests, expenses,
 *     elsewhere: { [semester]: requests waiting there }
 *   }
 *   PUT   { club_id, semester, allocated, note? }      set a club's allocation
 *   PATCH { kind: "request", id, action: approve | partial | reject,
 *           amount?, remarks? }                        decide (locked, in SQL)
 *   PATCH { kind: "expense", id, status: verified | rejected, remarks? }
 * "spent" counts verified bills. Every decision is audited.
 */

import { z } from "zod";
import { audit } from "@/lib/audit/log";
import logger from "@/lib/logger";
import { requireAdmin } from "@/lib/auth/require-admin";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { readAll, readAllIn } from "@/lib/supabase/read-all";
import { isMissing } from "@/lib/auth/require-staff";
import { semesterOf } from "@/lib/admin/governance";
import { EXPENSE_COLS, REQUEST_COLS, SEMESTER_KEY } from "@/lib/admin/budget";
import {
  badRequest,
  conflict,
  notFound,
  ok,
  serverError,
  validationError,
} from "@/lib/api/response";

const num = (v: unknown) => Number(v) || 0;

export async function GET(req: Request) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;
  const semester =
    new URL(req.url).searchParams.get("semester") || semesterOf(new Date());
  if (!SEMESTER_KEY.safeParse(semester).success)
    return badRequest("Invalid semester");

  const [clubs, allocs, requests] = await Promise.all([
    supabaseAdmin.from("clubs").select("id, name, is_active").order("name"),
    supabaseAdmin
      .from("club_budgets")
      .select("club_id, allocated, note")
      .eq("semester", semester),
    readAll((from, to) =>
      supabaseAdmin
        .from("budget_requests")
        .select(REQUEST_COLS)
        .eq("semester", semester)
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to)
    ),
  ]);
  const err = clubs.error ?? allocs.error ?? requests.error;
  if (err) {
    if (isMissing(err.code)) return ok({ available: false, semester });
    logger.error("[admin/budget]", err.message);
    return serverError("Could not load budgets");
  }
  const reqIds = (requests.data ?? []).map((r) => r.id as string);
  const { data: expenses, error: expErr } = await readAllIn(
    reqIds,
    (part, from, to) =>
      supabaseAdmin
        .from("budget_expenses")
        .select(EXPENSE_COLS)
        .in("request_id", part)
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to)
  );
  if (expErr) {
    logger.error("[admin/budget] bills:", expErr.message);
    return serverError("Could not load budgets");
  }

  const per = new Map<
    string,
    {
      club_id: string;
      name: string;
      allocated: number;
      note: string | null;
      approved: number;
      pending: number;
      spent: number;
    }
  >();
  for (const c of clubs.data ?? [])
    per.set(c.id, {
      club_id: c.id,
      name: c.name || "Unnamed club",
      allocated: 0,
      note: null,
      approved: 0,
      pending: 0,
      spent: 0,
    });
  for (const a of allocs.data ?? []) {
    const v = per.get(a.club_id);
    if (v) {
      v.allocated = num(a.allocated);
      v.note = a.note ?? null;
    }
  }
  let pendingCount = 0;
  for (const r of requests.data ?? []) {
    const v = per.get(r.club_id as string);
    if (!v) continue;
    if (r.status === "approved" || r.status === "partial")
      v.approved += num(r.amount_approved);
    if (r.status === "pending") {
      v.pending += num(r.amount_requested);
      pendingCount++;
    }
  }
  for (const x of expenses ?? []) {
    const v = per.get(x.club_id as string);
    if (v && x.status === "verified") v.spent += num(x.amount);
  }
  const rows = [...per.values()].map((v) => ({
    ...v,
    remaining: v.allocated - v.approved,
  }));
  const sum = (k: "allocated" | "approved" | "pending" | "spent") =>
    rows.reduce((s, r) => s + r[k], 0);

  // The menu badge counts every semester; say where the others are.
  const { data: waiting } = await supabaseAdmin
    .from("budget_requests")
    .select("semester")
    .eq("status", "pending")
    .neq("semester", semester);
  const elsewhere: Record<string, number> = {};
  for (const w of waiting ?? [])
    elsewhere[w.semester] = (elsewhere[w.semester] ?? 0) + 1;

  return ok({
    available: true,
    semester,
    elsewhere,
    summary: {
      allocated: sum("allocated"),
      approved: sum("approved"),
      pending: sum("pending"),
      pending_count: pendingCount,
      spent: sum("spent"),
      remaining: sum("allocated") - sum("approved"),
    },
    clubs: rows,
    requests: requests.data ?? [],
    expenses: expenses ?? [],
  });
}

const allocSchema = z.strictObject({
  club_id: z.uuid(),
  semester: SEMESTER_KEY,
  allocated: z.coerce.number().min(0).max(100_000_000),
  note: z.string().trim().max(500).optional(),
});

export async function PUT(req: Request) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;
  const parsed = allocSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return validationError(parsed.error.issues);
  const b = parsed.data;

  const [{ data: before }, { data: approved, error: aErr }] = await Promise.all(
    [
      supabaseAdmin
        .from("club_budgets")
        .select("allocated")
        .eq("club_id", b.club_id)
        .eq("semester", b.semester)
        .maybeSingle(),
      supabaseAdmin
        .from("budget_requests")
        .select("amount_approved")
        .eq("club_id", b.club_id)
        .eq("semester", b.semester)
        .in("status", ["approved", "partial"]),
    ]
  );
  if (aErr) {
    if (isMissing(aErr.code)) return badRequest("Budgets are not set up yet");
    return serverError("Could not save the allocation");
  }
  const used = (approved ?? []).reduce((s, r) => s + num(r.amount_approved), 0);
  if (b.allocated < used)
    return conflict(
      `₹${used.toLocaleString("en-IN")} is already approved for this club`
    );

  const { error } = await supabaseAdmin.from("club_budgets").upsert(
    {
      club_id: b.club_id,
      semester: b.semester,
      allocated: b.allocated,
      note: b.note ?? null,
      set_by: guard.admin.id,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "club_id,semester" }
  );
  if (error) {
    logger.error("[admin/budget] allocate:", error.message);
    return serverError("Could not save the allocation");
  }
  await audit({
    actor: { ...guard.admin, role: "admin" },
    action: "budget.allocate",
    entity: "club",
    entityId: b.club_id,
    details: {
      semester: b.semester,
      changes: {
        allocated: {
          before: before ? num(before.allocated) : null,
          after: b.allocated,
        },
      },
    },
  });
  return ok({ saved: true });
}

const decideSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("request"),
    id: z.uuid(),
    action: z.enum(["approve", "partial", "reject"]),
    amount: z.coerce.number().positive().optional(),
    remarks: z.string().trim().max(1000).optional(),
  }),
  z.strictObject({
    kind: z.literal("expense"),
    id: z.uuid(),
    status: z.enum(["verified", "rejected"]),
    remarks: z.string().trim().max(1000).optional(),
  }),
]);

export async function PATCH(req: Request) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;
  const parsed = decideSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return validationError(parsed.error.issues);
  const b = parsed.data;
  const actor = { ...guard.admin, role: "admin" };

  if (b.kind === "request") {
    if (b.action === "reject" && !b.remarks) return badRequest("Give a reason");
    if (b.action === "partial" && !b.amount)
      return badRequest("Enter the approved amount");
    const status =
      b.action === "approve"
        ? "approved"
        : b.action === "partial"
          ? "partial"
          : "rejected";
    const { data, error } = await supabaseAdmin.rpc("budget_decide", {
      p_request: b.id,
      p_status: status,
      p_amount: b.amount ?? null,
      p_remarks: b.remarks ?? null,
      p_actor: guard.admin.id,
      p_actor_name: guard.admin.email,
    });
    if (error) {
      // P0001 = a rule in budget_decide said no; its message is for people.
      if (error.code === "P0001") return conflict(error.message);
      if (isMissing(error.code) || error.code === "PGRST202")
        return badRequest("Budgets are not set up yet");
      logger.error("[admin/budget] decide:", error.message);
      return serverError("Could not save the decision");
    }
    const r = data as Record<string, unknown>;
    await audit({
      actor,
      action: `budget.${status}`,
      entity: "club",
      entityId: r.club_id as string,
      details: {
        request_id: b.id,
        requested: r.amount_requested,
        approved: r.amount_approved,
        remarks: b.remarks ?? null,
        changes: { status: { before: "pending", after: status } },
      },
    });
    return ok({ request: r });
  }

  const { data, error } = await supabaseAdmin
    .from("budget_expenses")
    .update({ status: b.status, remarks: b.remarks ?? null })
    .eq("id", b.id)
    .select("id, club_id, amount, status")
    .maybeSingle();
  if (error) return serverError("Could not update the bill");
  if (!data) return notFound("Bill not found");
  await audit({
    actor,
    action: `budget.expense_${b.status}`,
    entity: "club",
    entityId: data.club_id,
    details: {
      expense_id: b.id,
      amount: data.amount,
      remarks: b.remarks ?? null,
    },
  });
  return ok({ expense: data });
}
