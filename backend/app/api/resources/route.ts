/**
 * app/api/resources/route.ts
 *
 * GET ?from=ISO&to=ISO → { available, resources, busy }
 * For clubs, faculty and the admin: active venues and equipment, and the
 * APPROVED bookings in the range (when each resource is taken), so a club
 * can pick a free slot. Purpose and club are shown; nothing private.
 */

import { getActor } from "@/lib/auth/actor";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { isMissing } from "@/lib/auth/require-staff";
import {
  badRequest,
  forbidden,
  ok,
  serverError,
  SIGNED_OUT,
  unauthorized,
} from "@/lib/api/response";

export async function GET(req: Request) {
  const actor = await getActor();
  if (!actor) return unauthorized(SIGNED_OUT);
  if (actor.role === "student") return forbidden("Clubs and staff only");
  const url = new URL(req.url);
  const from = url.searchParams.get("from") ?? new Date().toISOString();
  const to =
    url.searchParams.get("to") ??
    new Date(Date.now() + 60 * 864e5).toISOString();
  if (Number.isNaN(Date.parse(from)) || Number.isNaN(Date.parse(to)))
    return badRequest("Invalid range");

  const [res, busy] = await Promise.all([
    supabaseAdmin
      .from("resources")
      .select("id, name, kind, location, capacity, quantity, notes")
      .eq("is_active", true)
      .order("kind")
      .order("name"),
    supabaseAdmin
      .from("resource_bookings")
      .select("id, resource_id, starts_at, ends_at, purpose, clubs(name)")
      .eq("status", "approved")
      .lt("starts_at", to)
      .gt("ends_at", from)
      .order("starts_at"),
  ]);
  const err = res.error ?? busy.error;
  if (err) {
    if (isMissing(err.code))
      return ok({ available: false, resources: [], busy: [] });
    return serverError("Could not load resources");
  }
  return ok({
    available: true,
    resources: res.data ?? [],
    busy: busy.data ?? [],
  });
}
