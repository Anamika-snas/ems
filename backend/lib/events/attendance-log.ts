/**
 * lib/events/attendance-log.ts (server only)
 *
 * Append-only audit trail for check-ins (public.event_attendance_log).
 * Writing it never blocks the check-in itself: a failure is logged only.
 */

import "server-only";
import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";

export type AttendanceAction =
  | "check_in"
  | "duplicate_scan"
  | "rejected_scan"
  | "manual_add"
  | "remove"
  | "import";

export async function logAttendance(entry: {
  event_id: string;
  action: AttendanceAction;
  actor_id: string;
  participant_id?: string | null;
  attendance_id?: string | null;
  method?: "qr" | "manual" | "import" | null;
  name?: string | null;
  detail?: string | null;
}) {
  const { error } = await supabaseAdmin.from("event_attendance_log").insert({
    participant_id: null,
    attendance_id: null,
    method: null,
    name: null,
    detail: null,
    ...entry,
  });
  if (error) logger.warn("[attendance-log]", error.message);
}
