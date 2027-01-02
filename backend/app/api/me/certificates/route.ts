/**
 * app/api/me/certificates/route.ts
 *
 * GET → the signed-in student's published certificates, matched by their
 *       email or by the roll number in their college email.
 */

import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getActor } from "@/lib/auth/actor";
import { isMissing } from "@/lib/auth/require-staff";
import { mineFilter } from "@/lib/student/records";
import { CERT_COLUMNS } from "@/lib/certificates";
import { ok, serverError, SIGNED_OUT, unauthorized } from "@/lib/api/response";

export async function GET() {
  const actor = await getActor();
  if (!actor) return unauthorized(SIGNED_OUT);

  const query = (hideRevoked: boolean) => {
    let q2 = supabaseAdmin
      .from("event_certificates")
      .select(
        `${CERT_COLUMNS}, events(name, start_datetime, category), clubs(name)`
      )
      .eq("status", "published")
      .or(mineFilter(actor.email, "participant_email"));
    // Revoked certificates disappear from the student's list.
    if (hideRevoked) q2 = q2.is("revoked_at", null);
    return q2.order("issued_at", { ascending: false });
  };
  let { data, error } = await query(true);
  // Before the operations migration there is no revoked_at column.
  if (error?.code === "42703") ({ data, error } = await query(false));
  if (error) {
    if (isMissing(error.code))
      return ok({ available: false, certificates: [] });
    logger.error("[me/certificates]", error.message);
    return serverError("Could not load your certificates");
  }
  return ok({ available: true, certificates: data ?? [] });
}
