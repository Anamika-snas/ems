/**
 * app/api/club/bookings/route.ts
 *
 * The signed-in club's venue / equipment bookings.
 *   GET                      → { available, bookings }
 *   POST bookingSchema       → ask for a resource; refused at once if an
 *                              approved booking already holds that time
 *   PATCH ?id= { action: "cancel" } → cancel a pending or approved booking
 */

import logger from "@/lib/logger";
import { requireClub } from "@/lib/auth/require-club";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { isMissing } from "@/lib/auth/require-staff";
import { BOOKING_COLS, bookingSchema } from "@/lib/admin/resources";
import { eventIdSchema } from "@/lib/api/schemas";
import {
  badRequest,
  conflict,
  created,
  ok,
  serverError,
  validationError,
} from "@/lib/api/response";

export async function GET() {
  const guard = await requireClub();
  if (guard.error) return guard.error;
  const { data, error } = await supabaseAdmin
    .from("resource_bookings")
    .select(BOOKING_COLS)
    .eq("club_id", guard.club.id)
    .order("starts_at", { ascending: false })
    .limit(300);
  if (error) {
    if (isMissing(error.code)) return ok({ available: false, bookings: [] });
    return serverError("Could not load bookings");
  }
  return ok({ available: true, bookings: data ?? [] });
}

export async function POST(req: Request) {
  const guard = await requireClub();
  if (guard.error) return guard.error;
  const parsed = bookingSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return validationError(parsed.error.issues);
  const b = parsed.data;
  if (Date.parse(b.starts_at) < Date.now() - 5 * 60_000)
    return badRequest("Pick a time in the future");

  const [{ data: res }, ev] = await Promise.all([
    supabaseAdmin
      .from("resources")
      .select("id, is_active")
      .eq("id", b.resource_id)
      .maybeSingle(),
    b.event_id
      ? supabaseAdmin
          .from("events")
          .select("id")
          .eq("id", b.event_id)
          .eq("club_id", guard.club.id)
          .maybeSingle()
      : Promise.resolve({ data: { id: null } }),
  ]);
  if (!res || res.is_active === false)
    return badRequest("That resource is not available");
  if (!ev.data) return badRequest("Pick one of your own events");

  const { data: taken } = await supabaseAdmin
    .from("resource_bookings")
    .select("id")
    .eq("resource_id", b.resource_id)
    .eq("status", "approved")
    .lt("starts_at", b.ends_at)
    .gt("ends_at", b.starts_at)
    .limit(1);
  if (taken?.length)
    return conflict("Already booked for part of that time. Pick another slot.");

  const { data, error } = await supabaseAdmin
    .from("resource_bookings")
    .insert({
      ...b,
      event_id: b.event_id ?? null,
      club_id: guard.club.id,
      requested_by: guard.club.id,
    })
    .select(BOOKING_COLS)
    .single();
  if (error) {
    if (isMissing(error.code)) return badRequest("Bookings are not set up yet");
    logger.error("[club/bookings] insert:", error.message);
    return serverError("Could not send the booking");
  }
  return created({ booking: data });
}

export async function PATCH(req: Request) {
  const guard = await requireClub();
  if (guard.error) return guard.error;
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!eventIdSchema.safeParse(id).success)
    return badRequest("Invalid booking");
  const body = await req.json().catch(() => null);
  if (body?.action !== "cancel") return badRequest("Unknown action");
  const { data, error } = await supabaseAdmin
    .from("resource_bookings")
    .update({ status: "cancelled" })
    .eq("id", id)
    .eq("club_id", guard.club.id)
    .in("status", ["pending", "approved"])
    .select("id")
    .maybeSingle();
  if (error) return serverError("Could not cancel");
  if (!data) return conflict("This booking can't be cancelled");
  return ok({ id });
}
