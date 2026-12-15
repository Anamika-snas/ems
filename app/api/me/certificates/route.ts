/**
 * app/api/me/certificates/route.ts
 *
 * GET → the signed-in student's published certificates, matched by their
 *       email or by the roll number in their college email.
 */

import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getActor } from "@/lib/auth/actor";
import { rollFromEmail } from "@/lib/college/roll";
import { CERT_COLUMNS } from "@/lib/certificates";
import { ok, unauthorized } from "@/lib/api/response";

export async function GET() {
  const actor = await getActor();
  if (!actor) return unauthorized("Not authenticated");

  const roll = rollFromEmail(actor.email);
  // Quoted so dots and @ in values can't be read as filter syntax.
  const q = (v: string) => `"${v.replace(/["\\]/g, "")}"`;
  const match = [`participant_email.eq.${q(actor.email)}`];
  if (roll) match.push(`roll_no.ilike.${q(roll)}`);

  const query = (hideRevoked: boolean) => {
    let q2 = supabaseAdmin
      .from("event_certificates")
      .select(
        `${CERT_COLUMNS}, events(name, start_datetime, category), clubs(name)`
      )
      .eq("status", "published")
      .or(match.join(","));
    // Revoked certificates disappear from the student's list.
    if (hideRevoked) q2 = q2.is("revoked_at", null);
    return q2.order("issued_at", { ascending: false });
  };
  let { data, error } = await query(true);
  // Before the operations migration there is no revoked_at column.
  if (error?.code === "42703") ({ data, error } = await query(false));
  if (error) {
    logger.warn("[me/certificates]", error.message);
    return ok({ available: false, certificates: [] });
  }
  return ok({ available: true, certificates: data ?? [] });
}
