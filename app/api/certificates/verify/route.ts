/**
 * app/api/certificates/verify/route.ts
 *
 * GET ?serial=EMS-2026-… → { id } of the published certificate with that
 * serial, so anyone holding a printed copy can check it. The result page
 * (/certificate/[id]) shows whether it is genuine or revoked.
 */

import { supabaseAdmin } from "@/lib/supabase/admin";
import { badRequest, notFound, ok } from "@/lib/api/response";

export async function GET(req: Request) {
  const serial = (new URL(req.url).searchParams.get("serial") ?? "")
    .trim()
    .toUpperCase();
  if (!/^EMS-\d{4}-[A-Z0-9]{4,20}$/.test(serial))
    return badRequest("Enter the ID as printed, like EMS-2026-1A2B3C4D5E");
  const { data } = await supabaseAdmin
    .from("event_certificates")
    .select("id")
    .eq("serial", serial)
    .eq("status", "published")
    .maybeSingle();
  if (!data) return notFound("No certificate has this ID");
  return ok({ id: data.id });
}
