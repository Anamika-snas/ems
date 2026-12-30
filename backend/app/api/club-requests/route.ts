/**
 * app/api/club-requests/route.ts
 *
 * A signed-in student or faculty member asks the college to start a club.
 *   GET  → { available, requests }  the caller's own requests
 *   POST → { name, category, description, objectives, proposed_faculty,
 *            contact_email? }
 * The admin decides in /api/admin/club-requests. At most 3 open requests
 * per person.
 */

import logger from "@/lib/logger";
import { getActor } from "@/lib/auth/actor";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { isMissing } from "@/lib/auth/require-staff";
import { REQUEST_COLUMNS, clubRequestSchema } from "@/lib/admin/club-requests";
import {
  badRequest,
  conflict,
  created,
  forbidden,
  ok,
  serverError,
  unauthorized,
  validationError,
} from "@/lib/api/response";

export async function GET() {
  const actor = await getActor();
  if (!actor) return unauthorized("Not authenticated");
  const { data, error } = await supabaseAdmin
    .from("club_requests")
    .select(REQUEST_COLUMNS)
    .eq("requested_by", actor.id)
    .order("created_at", { ascending: false });
  if (error) {
    if (isMissing(error.code)) return ok({ available: false, requests: [] });
    logger.error("[club-requests] list:", error.message);
    return serverError("Could not load requests");
  }
  return ok({ available: true, requests: data ?? [] });
}

export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor) return unauthorized("Not authenticated");
  if (actor.role === "club" || actor.role === "admin")
    return forbidden("Students and faculty can request a new club");

  const parsed = clubRequestSchema.safeParse(
    await req.json().catch(() => null)
  );
  if (!parsed.success) return validationError(parsed.error.issues);
  const b = parsed.data;

  const [{ count, error: cErr }, { data: same }, { data: me }] =
    await Promise.all([
      supabaseAdmin
        .from("club_requests")
        .select("id", { count: "exact", head: true })
        .eq("requested_by", actor.id)
        .eq("status", "pending"),
      supabaseAdmin.from("clubs").select("id").ilike("name", b.name).limit(1),
      supabaseAdmin
        .from("users")
        .select("full_name")
        .eq("id", actor.id)
        .maybeSingle(),
    ]);
  if (cErr) {
    if (isMissing(cErr.code))
      return badRequest("Club requests are not set up yet");
    return serverError("Could not send the request");
  }
  if ((count ?? 0) >= 3)
    return conflict(
      "You already have 3 requests waiting. Wait for a decision."
    );
  if (same?.length) return conflict("A club with this name already exists");

  const { data, error } = await supabaseAdmin
    .from("club_requests")
    .insert({
      ...b,
      contact_email: b.contact_email ?? actor.email,
      requested_by: actor.id,
      requested_by_name: me?.full_name ?? null,
    })
    .select(REQUEST_COLUMNS)
    .single();
  if (error) {
    logger.error("[club-requests] insert:", error.message);
    return serverError("Could not send the request");
  }
  return created({ request: data });
}
