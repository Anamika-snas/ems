/**
 * lib/auth/require-staff.ts  (server only)
 *
 * Guard for oversight routes that both the college admin and faculty
 * coordinators may read. The admin sees every club. A faculty member sees
 * only the clubs whose clubs.faculty_coordinator_id is their own id: the
 * list is read from the database on every call, never taken from the client.
 */

import type { NextResponse } from "next/server";
import { getActor, type Actor } from "@/lib/auth/actor";
import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import {
  forbidden,
  serverError,
  SIGNED_OUT,
  unauthorized,
  type ApiErrorBody,
} from "@/lib/api/response";

export type Staff = {
  actor: Actor;
  isAdmin: boolean;
  /** null = every club (admin). Otherwise the faculty member's clubs. */
  clubIds: string[] | null;
};

type Guard =
  | { staff: Staff; error?: undefined }
  | { staff?: undefined; error: NextResponse<ApiErrorBody> };

export async function requireStaff(): Promise<Guard> {
  const actor = await getActor();
  if (!actor) return { error: unauthorized(SIGNED_OUT) };
  if (actor.role === "admin")
    return { staff: { actor, isAdmin: true, clubIds: null } };
  if (actor.role !== "faculty")
    return { error: forbidden("Admin or faculty access required") };

  const { data, error } = await supabaseAdmin
    .from("clubs")
    .select("id")
    .eq("faculty_coordinator_id", actor.id);
  if (error) {
    // Before the governance migration the column is missing: no clubs.
    if (error.code === "42703")
      return { staff: { actor, isAdmin: false, clubIds: [] } };
    logger.error("[staff] club lookup error:", error.message);
    return { error: serverError("Could not verify access") };
  }
  return {
    staff: {
      actor,
      isAdmin: false,
      clubIds: (data ?? []).map((c) => c.id as string),
    },
  };
}

/** May this staff member see this club? */
export function staffCanSee(staff: Staff, clubId: string | null | undefined) {
  if (staff.clubIds === null) return true;
  return !!clubId && staff.clubIds.includes(clubId);
}

/** Missing table / column: the migration has not been run yet. */
export const isMissing = (code?: string | null) =>
  code === "42P01" ||
  code === "42703" ||
  code === "PGRST205" ||
  code === "PGRST204";
