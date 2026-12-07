/**
 * app/api/admin/registrations/route.ts
 *
 * GET → every registration across clubs, newest first (up to 5,000), with
 * the event, club, category, fee (INR) and the student's college details.
 */

import logger from "@/lib/logger";
import { requireAdmin } from "@/lib/auth/require-admin";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { ok, serverError } from "@/lib/api/response";

export interface AdminRegistration {
  id: string;
  name: string;
  email: string;
  roll_no: string | null;
  department: string | null;
  branch: string | null;
  year_of_study: number | null;
  section: string | null;
  phone: string | null;
  status: string;
  pass_type: string;
  registered_at: string;
  event_id: string;
  event_name: string;
  club_name: string | null;
  category: string | null;
  fee_inr: number;
  team: boolean;
}

export async function GET() {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;

  const { data: regs, error } = await supabaseAdmin
    .from("event_participants")
    .select("*")
    .order("registration_date", { ascending: false })
    .limit(5000);
  if (error) {
    logger.error("[admin/registrations] read error:", error.message);
    return serverError("Could not load registrations");
  }
  const ids = [...new Set((regs ?? []).map((r) => r.event_id as string))];
  const events = new Map<string, Record<string, unknown>>();
  for (let i = 0; i < ids.length; i += 150) {
    const { data, error: eErr } = await supabaseAdmin
      .from("events")
      .select("id, name, category, registration_fee, clubs(name)")
      .in("id", ids.slice(i, i + 150));
    if (eErr) {
      logger.error("[admin/registrations] events error:", eErr.message);
      return serverError("Could not load registrations");
    }
    for (const e of data ?? []) events.set(e.id as string, e);
  }
  const registrations: AdminRegistration[] = (regs ?? []).map((r) => {
    const e = events.get(r.event_id as string) ?? {};
    const club = e.clubs as { name?: string } | { name?: string }[] | null;
    return {
      id: r.id,
      name: r.name,
      email: r.email,
      roll_no: r.roll_no ?? null,
      department: r.department ?? null,
      branch: r.branch ?? null,
      year_of_study: r.year_of_study ?? null,
      section: r.section ?? null,
      phone: r.phone ?? null,
      status: r.registration_status,
      pass_type: r.pass_type,
      registered_at: r.registration_date,
      event_id: r.event_id,
      event_name: (e.name as string) ?? "Event",
      club_name: (Array.isArray(club) ? club[0]?.name : club?.name) ?? null,
      category: (e.category as string) ?? null,
      fee_inr: Number(e.registration_fee) || 0,
      team: !!r.team_id,
    };
  });
  return ok({ registrations });
}
