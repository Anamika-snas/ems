/**
 * app/api/admin/students/route.ts
 *
 * GET ?q= → student accounts with roll number, branch and year (from the
 * college email), section, phone, how many events they registered for and
 * whether they are blocked. Blocking uses PATCH /api/admin/users/[id].
 */

import logger from "@/lib/logger";
import { requireAdmin } from "@/lib/auth/require-admin";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { parseRoll, rollFromEmail } from "@/lib/college/roll";
import { ok, serverError } from "@/lib/api/response";

export interface AdminStudent {
  id: string;
  name: string;
  email: string;
  roll_no: string | null;
  branch: string | null;
  year_of_study: number | null;
  section: string | null;
  phone: string | null;
  registrations: number;
  is_active: boolean;
  created_at: string | null;
}

export async function GET() {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;

  const [{ data: users, error }, { data: regs, error: rErr }] =
    await Promise.all([
      supabaseAdmin
        .from("users")
        .select("*")
        .in("role", ["user", "student"])
        .order("created_at", { ascending: false })
        .limit(5000),
      supabaseAdmin.from("event_participants").select("email").limit(50000),
    ]);
  if (error || rErr) {
    logger.error("[admin/students] read error:", (error ?? rErr)!.message);
    return serverError("Could not load students");
  }
  const count = new Map<string, number>();
  for (const r of regs ?? []) {
    const k = String(r.email).toLowerCase();
    count.set(k, (count.get(k) ?? 0) + 1);
  }
  const students: AdminStudent[] = (users ?? []).map((u) => {
    const email = String(u.email).toLowerCase();
    const roll = rollFromEmail(email);
    const info = roll ? parseRoll(roll) : null;
    return {
      id: u.id,
      name:
        u.full_name ||
        [u.first_name, u.last_name].filter(Boolean).join(" ") ||
        email.split("@")[0],
      email,
      roll_no: roll,
      branch: info?.branch ?? null,
      year_of_study: info?.yearOfStudy ?? null,
      section: u.section ?? null,
      phone: u.phone_number ?? null,
      registrations: count.get(email) ?? 0,
      is_active: u.is_active !== false,
      created_at: u.created_at ?? null,
    };
  });
  return ok({ students });
}
