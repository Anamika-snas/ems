/**
 * app/api/events/[id]/student-options/route.ts
 *
 * Rules for registered students, set by the club running the event (or the
 * admin): may they cancel, until when, and may feedback be anonymous.
 *   GET → current rules    PATCH → change them
 */

import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireEventManager } from "@/lib/auth/require-event-manager";
import { getActor } from "@/lib/auth/actor";
import { audit } from "@/lib/audit/log";
import { studentOptionsSchema } from "@/lib/student/schemas";
import {
  badRequest,
  notFound,
  ok,
  serverError,
  validationError,
} from "@/lib/api/response";

type RouteContext = { params: Promise<{ id: string }> };

const load = async (id: string) =>
  (await supabaseAdmin.from("events").select("*").eq("id", id).maybeSingle())
    .data;
const pick = (e: Record<string, unknown>) => ({
  allow_cancellation: e.allow_cancellation !== false,
  cancellation_closes_at: e.cancellation_closes_at ?? null,
  anonymous_feedback: e.anonymous_feedback !== false,
});

export async function GET(_req: Request, { params }: RouteContext) {
  const { id } = await params;
  const guard = await requireEventManager(id, { readOnly: true });
  if (guard.error) return guard.error;
  const ev = await load(id);
  if (!ev) return notFound("Event not found");
  return ok({ available: "allow_cancellation" in ev, ...pick(ev) });
}

export async function PATCH(req: Request, { params }: RouteContext) {
  const { id } = await params;
  const guard = await requireEventManager(id);
  if (guard.error) return guard.error;
  const parsed = studentOptionsSchema.safeParse(
    await req.json().catch(() => null)
  );
  if (!parsed.success) return validationError(parsed.error.issues);
  const ev = await load(id);
  if (!ev) return notFound("Event not found");
  const closes = parsed.data.cancellation_closes_at;
  if (
    closes &&
    ev.start_datetime &&
    Date.parse(closes) > Date.parse(ev.start_datetime)
  )
    return badRequest("The last time to cancel must be before the start.");

  const { error } = await supabaseAdmin
    .from("events")
    .update(parsed.data)
    .eq("id", id);
  if (error) {
    logger.error("[student-options]", error.message);
    return serverError("Could not save");
  }
  const actor = await getActor();
  if (actor)
    await audit({
      actor,
      action: "event.student_options",
      entity: "event",
      entityId: id,
      details: { before: pick(ev), after: parsed.data },
    });
  return ok(parsed.data);
}
