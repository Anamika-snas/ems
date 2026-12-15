/**
 * lib/student/records.ts  (server only)
 *
 * A student's rows in event tables are matched by their account email or,
 * for lists a club typed in, by the roll number in their college email.
 * Both come from the signed-in account, never from the request.
 */

import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { rollFromEmail } from "@/lib/college/roll";

/** Quoted so dots and @ in values can't be read as filter syntax. */
const quote = (v: string) => `"${v.replace(/["\\]/g, "")}"`;

/** PostgREST `or` filter: this email, or this roll number. */
export function mineFilter(email: string, emailCol = "email") {
  const roll = rollFromEmail(email);
  const parts = [`${emailCol}.ilike.${quote(email.replace(/[%*]/g, ""))}`];
  if (roll) parts.push(`roll_no.ilike.${quote(roll)}`);
  return parts.join(",");
}

/** When this student was checked in to the event, or null. */
export async function attendedAt(eventId: string, email: string) {
  const { data } = await supabaseAdmin
    .from("event_attendance")
    .select("created_at")
    .eq("event_id", eventId)
    .or(mineFilter(email))
    .order("created_at")
    .limit(1)
    .maybeSingle();
  return (data?.created_at as string | undefined) ?? null;
}
