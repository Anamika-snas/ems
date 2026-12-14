/**
 * app/api/certificates/[id]/route.ts
 *
 * GET → one published certificate with its event and club, so anyone with
 *       the link (or the serial printed on it) can check it is genuine.
 *       Drafts are not shown. The email is never returned. A certificate the
 *       college revoked comes back with revoked: true and the reason, so a
 *       check never mistakes it for a valid one.
 */

import { supabaseAdmin } from "@/lib/supabase/admin";
import { eventIdSchema } from "@/lib/api/schemas";
import { badRequest, notFound, ok } from "@/lib/api/response";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: RouteContext) {
  const { id } = await params;
  if (!eventIdSchema.safeParse(id).success) return badRequest("Invalid id");

  const { data } = await supabaseAdmin
    .from("event_certificates")
    // "*" so this works before and after the revocation columns exist.
    .select("*, events(name, start_datetime), clubs(name)")
    .eq("id", id)
    .eq("status", "published")
    .maybeSingle();
  if (!data) return notFound("Certificate not found");
  const {
    participant_email: _email,
    revoked_by: _by,
    club_id: _club,
    ...pub
  } = data as Record<string, unknown>;
  void _email;
  void _by;
  void _club;
  return ok({
    certificate: {
      ...pub,
      revoked: !!pub.revoked_at,
      revoke_reason: pub.revoked_at ? (pub.revoke_reason ?? null) : null,
    },
  });
}
