/**
 * app/api/admin/overview/route.ts
 *
 * GET → what the dashboard home needs beyond /api/admin/dashboard:
 *   queues:  counts waiting for the admin (events, club requests, budget
 *            requests, bookings, semester reports, results to verify);
 *            null for a queue whose table doesn't exist yet
 *   budget:  this semester's allocated / approved / pending (INR)
 *   clubs:   how many clubs per status
 *   recent:  the last 8 audit entries
 *   trend:   registrations per day, last 30 days; null if they can't be read
 * Read only.
 */

import { requireAdmin } from "@/lib/auth/require-admin";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { readAll } from "@/lib/supabase/read-all";
import { TREND_DAYS, trendOf } from "@/lib/clubs/overview";
import { clubStatusOf, semesterOf } from "@/lib/admin/governance";
import { ok } from "@/lib/api/response";

const count = async (
  table: string,
  where: (q: ReturnType<typeof base>) => ReturnType<typeof base>
) => {
  const { count: n, error } = await where(base(table));
  return error ? null : (n ?? 0);
};
const base = (table: string) =>
  supabaseAdmin.from(table).select("id", { count: "exact", head: true });

export async function GET() {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;
  const semester = semesterOf(new Date());
  const since = new Date(Date.now() - TREND_DAYS * 86_400_000).toISOString();

  const [
    events,
    clubRequests,
    budgets,
    bookings,
    reviews,
    results,
    clubs,
    budgetRows,
    allocs,
    recent,
    regs,
  ] = await Promise.all([
    count("events", (q) =>
      q.in("status", ["pending_approval", "under_review"])
    ),
    count("club_requests", (q) => q.eq("status", "pending")),
    count("budget_requests", (q) => q.eq("status", "pending")),
    count("resource_bookings", (q) => q.eq("status", "pending")),
    count("semester_reviews", (q) => q.eq("status", "submitted")),
    count("events", (q) => q.eq("results_status", "submitted")),
    supabaseAdmin.from("clubs").select("*"),
    supabaseAdmin
      .from("budget_requests")
      .select("status, amount_requested, amount_approved")
      .eq("semester", semester),
    supabaseAdmin
      .from("club_budgets")
      .select("allocated")
      .eq("semester", semester),
    supabaseAdmin
      .from("audit_logs")
      .select(
        "id, actor_email, actor_role, action, entity, entity_id, details, created_at"
      )
      .order("created_at", { ascending: false })
      .limit(8),
    readAll<{ registration_date: string | null }>((from, to) =>
      supabaseAdmin
        .from("event_participants")
        .select("registration_date")
        .gte("registration_date", since)
        .order("id")
        .range(from, to)
    ),
  ]);

  const byStatus: Record<string, number> = {};
  for (const c of clubs.data ?? []) {
    const s = clubStatusOf(c);
    byStatus[s] = (byStatus[s] ?? 0) + 1;
  }
  const rows = budgetRows.error ? null : (budgetRows.data ?? []);
  return ok({
    semester,
    queues: { events, clubRequests, budgets, bookings, reviews, results },
    budget: rows
      ? {
          allocated: allocs.error
            ? 0
            : (allocs.data ?? []).reduce(
                (s, r) => s + (Number(r.allocated) || 0),
                0
              ),
          approved: rows
            .filter((r) => r.status === "approved" || r.status === "partial")
            .reduce((s, r) => s + (Number(r.amount_approved) || 0), 0),
          pending: rows
            .filter((r) => r.status === "pending")
            .reduce((s, r) => s + (Number(r.amount_requested) || 0), 0),
        }
      : null,
    clubs: byStatus,
    recent: recent.data ?? [],
    trend: regs.data && trendOf(regs.data.map((r) => r.registration_date)),
  });
}
