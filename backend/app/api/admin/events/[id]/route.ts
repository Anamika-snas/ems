/**
 * app/api/admin/events/[id]/route.ts
 *
 * PATCH  → the admin approves, hides (rejected), or reopens any event,
 *          and/or edits its details. Body: see adminUpdateEventSchema.
 * DELETE → the admin removes an event for good. Refused while people are
 *          registered (that would delete their tickets too); hide it instead.
 */

import { audit } from "@/lib/audit/log";
import logger from "@/lib/logger";
import { requireAdmin } from "@/lib/auth/require-admin";
import { announceChanges, rememberDetails } from "@/lib/events/notify-changes";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { adminUpdateEventSchema, eventIdSchema } from "@/lib/api/schemas";
import {
  badRequest,
  conflict,
  notFound,
  ok,
  serverError,
  validationError,
} from "@/lib/api/response";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: RouteContext) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;

  const { id } = await params;
  if (!eventIdSchema.safeParse(id).success)
    return badRequest("Invalid event id");

  const body = await req.json().catch(() => null);
  const parsed = adminUpdateEventSchema.safeParse(body ?? {});
  if (!parsed.success) return validationError(parsed.error.issues);
  const change = parsed.data;

  // Only one of start/end sent: check it against the stored other end.
  if (!!change.start_datetime !== !!change.end_datetime) {
    const { data: cur } = await supabaseAdmin
      .from("events")
      .select("start_datetime, end_datetime")
      .eq("id", id)
      .maybeSingle();
    if (!cur) return notFound("Event not found");
    const start = new Date(change.start_datetime ?? cur.start_datetime);
    const end = new Date(change.end_datetime ?? cur.end_datetime);
    if (end < start) return badRequest("End must be after start");
  }

  if (change.club_id) {
    const { data: club } = await supabaseAdmin
      .from("clubs")
      .select("id")
      .eq("id", change.club_id)
      .maybeSingle();
    if (!club) return badRequest("That club does not exist");
  }

  const update: Record<string, unknown> = {
    ...change,
    updated_at: new Date().toISOString(),
  };
  // The public pages read either field for the blurb; keep them in step.
  if (change.description !== undefined) {
    update.additional_details = change.description;
  }

  const { data: before } = await supabaseAdmin
    .from("events")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (!before) return notFound("Event not found");
  if (change.status && before.status === "cancelled")
    return conflict("A cancelled event can't be opened again");
  if (change.status)
    Object.assign(update, rememberDetails(before, change.status));

  const { data: saved, error } = await supabaseAdmin
    .from("events")
    .update(update)
    .eq("id", id)
    .select("*")
    .maybeSingle();

  if (error) {
    logger.error("[admin/events] update error:", error.message);
    return serverError("Could not update the event");
  }
  if (!saved) return notFound("Event not found");
  const data = { id: saved.id, status: saved.status };
  await announceChanges(before, saved);

  await audit({
    actor: { ...guard.admin, role: "admin" },
    action: "event.update",
    entity: "event",
    entityId: id,
    details: change,
  });
  return ok({ event: data });
}

export async function DELETE(_req: Request, { params }: RouteContext) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;

  const { id } = await params;
  if (!eventIdSchema.safeParse(id).success)
    return badRequest("Invalid event id");

  const { count, error: countErr } = await supabaseAdmin
    .from("event_participants")
    .select("id", { count: "exact", head: true })
    .eq("event_id", id);
  if (countErr) {
    logger.error("[admin/events] registration check error:", countErr.message);
    return serverError("Could not check registrations");
  }
  if (count && count > 0) {
    return conflict(
      `${count} ${count === 1 ? "person is" : "people are"} registered. Hide the event instead of deleting it.`
    );
  }

  const { data, error } = await supabaseAdmin
    .from("events")
    .delete()
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) {
    logger.error("[admin/events] delete error:", error.message);
    return serverError("Could not delete the event");
  }
  if (!data) return notFound("Event not found");

  await audit({
    actor: { ...guard.admin, role: "admin" },
    action: "event.delete",
    entity: "event",
    entityId: id,
  });
  return ok({ id });
}
