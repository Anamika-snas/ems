/**
 * app/api/events/[id]/checkin-pass/route.ts
 *
 * GET → the signed-in student's own check-in code for this event, if their
 *       registration is confirmed, and when they were checked in (only the
 *       organizers can check someone in). The QR image is drawn in the browser.
 */

import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { eventIdSchema } from "@/lib/api/schemas";
import { badRequest, notFound, ok, unauthorized } from "@/lib/api/response";
import { checkinToken } from "@/lib/events/checkin-token";
import { statusOf } from "@/lib/events/live-stats";
import { attendedAt } from "@/lib/student/records";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: RouteContext) {
  const { id } = await params;
  if (!eventIdSchema.safeParse(id).success) return badRequest("Invalid event");
  const session = await getServerSession(authOptions);
  const email = session?.user?.email?.toLowerCase();
  if (!email) return unauthorized("Not authenticated");

  const { data: reg } = await supabaseAdmin
    .from("event_participants")
    .select("id, name, pass_type, registration_status")
    .eq("event_id", id)
    .eq("email", email)
    .maybeSingle();
  if (!reg) return notFound("You're not registered for this event");
  const status = statusOf(reg);
  if (status !== "confirmed") return ok({ status, token: null });
  return ok({
    status,
    token: checkinToken(id, reg.id),
    name: reg.name,
    checked_in_at: await attendedAt(id, email),
  });
}
