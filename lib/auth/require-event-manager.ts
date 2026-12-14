/**
 * lib/auth/require-event-manager.ts
 *
 * Server-only guard for routes that change one event's results or
 * attendance. Allowed: the club that owns the event (clubs.id = owner's user
 * id = events.club_id), or the admin. Blocked accounts are refused.
 */

import type { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { eventIdSchema } from "@/lib/api/schemas";
import {
  badRequest,
  forbidden,
  notFound,
  serverError,
  unauthorized,
  type ApiErrorBody,
} from "@/lib/api/response";

export type EventManager = {
  userId: string;
  isAdmin: boolean;
  event: { id: string; name: string; club_id: string | null };
};

type Guard =
  | { manager: EventManager; error?: undefined }
  | { manager?: undefined; error: NextResponse<ApiErrorBody> };

export async function requireEventManager(
  eventId: string,
  /** Reading only: also lets in the club's faculty coordinator. */
  opts: { readOnly?: boolean } = {}
): Promise<Guard> {
  if (!eventIdSchema.safeParse(eventId).success) {
    return { error: badRequest("Invalid event id") };
  }

  const session = await getServerSession(authOptions);
  const email = session?.user?.email;
  if (!email) return { error: unauthorized("Not authenticated") };

  const [{ data: user, error: userErr }, { data: event, error: eventErr }] =
    await Promise.all([
      supabaseAdmin.from("users").select("*").eq("email", email).maybeSingle(),
      supabaseAdmin
        .from("events")
        .select("id, name, club_id")
        .eq("id", eventId)
        .maybeSingle(),
    ]);

  if (userErr || eventErr) {
    logger.error("[event-manager] lookup error");
    return { error: serverError("Could not verify access") };
  }
  if (!user || user.is_active === false) {
    return { error: forbidden("Your account can't do this") };
  }
  if (!event) return { error: notFound("Event not found") };

  const isAdmin = user.role === "admin";
  const ownsIt = user.role === "club" && event.club_id === user.id;
  if (!isAdmin && !ownsIt && opts.readOnly && user.role === "faculty") {
    const { data: club } = await supabaseAdmin
      .from("clubs")
      .select("faculty_coordinator_id")
      .eq("id", event.club_id)
      .maybeSingle();
    if (club?.faculty_coordinator_id === user.id) {
      return { manager: { userId: user.id, isAdmin: false, event } };
    }
  }
  if (!isAdmin && !ownsIt) {
    return { error: forbidden("Only the club running this event can do this") };
  }

  return { manager: { userId: user.id, isAdmin, event } };
}
