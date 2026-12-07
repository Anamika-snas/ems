/**
 * app/api/admin/dashboard/route.ts
 *
 * GET → college-wide numbers for the admin dashboard: events by stage,
 * what waits for review, clubs, students, registrations, fees (INR) and the
 * next events.
 */

import logger from "@/lib/logger";
import { requireAdmin } from "@/lib/auth/require-admin";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { eventStage, type Stage } from "@/lib/events/lifecycle";
import { ok, serverError } from "@/lib/api/response";

export interface AdminDashboard {
  events: number;
  byStage: Partial<Record<Stage, number>>;
  toReview: number;
  resultsWaiting: number;
  clubs: number;
  students: number;
  registrations: number;
  registrations30d: number;
  /** Sum of fees of confirmed paid registrations, in rupees. */
  feesInr: number;
  byCategory: { category: string; events: number }[];
  upcoming: {
    id: string;
    name: string;
    start_datetime: string | null;
    club_name: string | null;
    category: string | null;
  }[];
}

export async function GET() {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;

  const since = new Date(Date.now() - 30 * 864e5).toISOString();
  const [evRes, clubsRes, studentsRes, regRes, recentRes] = await Promise.all([
    supabaseAdmin.from("events").select("*, clubs(name)").limit(5000),
    supabaseAdmin
      .from("clubs")
      .select("id", { count: "exact", head: true })
      .neq("is_active", false),
    supabaseAdmin
      .from("users")
      .select("id", { count: "exact", head: true })
      .in("role", ["user", "student"]),
    supabaseAdmin
      .from("event_participants")
      .select("event_id, registration_status, pass_type")
      .limit(20000),
    supabaseAdmin
      .from("event_participants")
      .select("id", { count: "exact", head: true })
      .gte("registration_date", since),
  ]);
  const failed = [evRes, clubsRes, studentsRes, regRes, recentRes].find(
    (r) => r.error
  );
  if (failed?.error) {
    logger.error("[admin/dashboard] read error:", failed.error.message);
    return serverError("Could not load the dashboard");
  }

  const events = (evRes.data ?? []) as Record<string, unknown>[];
  const byStage: Partial<Record<Stage, number>> = {};
  const byCat = new Map<string, number>();
  const fee = new Map<string, number>();
  for (const e of events) {
    const s = eventStage(e);
    byStage[s] = (byStage[s] ?? 0) + 1;
    const c = (e.category as string) || "uncategorised";
    byCat.set(c, (byCat.get(c) ?? 0) + 1);
    fee.set(e.id as string, Number(e.registration_fee) || 0);
  }
  let feesInr = 0;
  for (const r of regRes.data ?? []) {
    if (r.registration_status === "approved" && r.pass_type !== "waitlist") {
      feesInr += fee.get(r.event_id as string) ?? 0;
    }
  }
  const now = Date.now();
  const upcoming = events
    .filter(
      (e) =>
        e.status === "approved" &&
        !e.archived_at &&
        typeof e.start_datetime === "string" &&
        new Date(e.start_datetime).getTime() >= now
    )
    .sort((a, b) =>
      String(a.start_datetime).localeCompare(String(b.start_datetime))
    )
    .slice(0, 6)
    .map((e) => ({
      id: e.id as string,
      name: e.name as string,
      start_datetime: (e.start_datetime as string) ?? null,
      club_name:
        ((e.clubs as { name?: string } | null)?.name as string) ?? null,
      category: (e.category as string) ?? null,
    }));

  const data: AdminDashboard = {
    events: events.length,
    byStage,
    toReview: (byStage.submitted ?? 0) + (byStage.under_review ?? 0),
    resultsWaiting: events.filter((e) => e.results_status === "submitted")
      .length,
    clubs: clubsRes.count ?? 0,
    students: studentsRes.count ?? 0,
    registrations: (regRes.data ?? []).length,
    registrations30d: recentRes.count ?? 0,
    feesInr,
    byCategory: [...byCat.entries()]
      .map(([category, n]) => ({ category, events: n }))
      .sort((a, b) => b.events - a.events),
    upcoming,
  };
  return ok(data);
}
