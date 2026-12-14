/**
 * app/api/events/[id]/sessions/route.ts
 *
 * The event's schedule, for the club that runs it (or the admin).
 *   GET   → sessions, event dates and whether the schedule is published
 *   PUT   { sessions } → save the whole schedule (adds, edits, removes,
 *         order). Refused if it has errors (bad times, outside the event
 *         dates, two sessions in one venue at once); speaker clashes are
 *         returned as warnings and saved.
 *   PATCH { published: boolean } → publish / unpublish on the event page
 */

import { z } from "zod";
import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireEventManager } from "@/lib/auth/require-event-manager";
import { conflict, ok, serverError, validationError } from "@/lib/api/response";
import {
  SESSION_COLUMNS,
  scheduleIssues,
  scheduleSchema,
  type Session,
} from "@/lib/events/schedule";

type RouteContext = { params: Promise<{ id: string }> };

async function eventDates(id: string) {
  const { data } = await supabaseAdmin
    .from("events")
    .select("id, start_datetime, end_datetime, schedule_published_at")
    .eq("id", id)
    .maybeSingle();
  return data;
}

async function list(id: string) {
  return supabaseAdmin
    .from("event_sessions")
    .select(SESSION_COLUMNS)
    .eq("event_id", id)
    .order("starts_at")
    .order("position");
}

export async function GET(_req: Request, { params }: RouteContext) {
  const { id } = await params;
  const guard = await requireEventManager(id, { readOnly: true });
  if (guard.error) return guard.error;

  const [ev, sessions] = await Promise.all([eventDates(id), list(id)]);
  if (sessions.error || !ev) {
    logger.warn("[sessions] list", sessions.error?.message);
    return ok({
      available: false,
      sessions: [],
      event: ev ?? null,
      published_at: null,
    });
  }
  const rows = (sessions.data ?? []) as Session[];
  return ok({
    available: true,
    event: { start_datetime: ev.start_datetime, end_datetime: ev.end_datetime },
    published_at: ev.schedule_published_at,
    sessions: rows,
    issues: scheduleIssues(rows, ev),
  });
}

export async function PUT(req: Request, { params }: RouteContext) {
  const { id } = await params;
  const guard = await requireEventManager(id);
  if (guard.error) return guard.error;

  const parsed = scheduleSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return validationError(parsed.error.issues);
  const ev = await eventDates(id);
  if (!ev) return serverError("Event not found");

  const sessions = parsed.data.sessions;
  const issues = scheduleIssues(sessions, ev);
  const errors = issues.filter((i) => i.level === "error");
  if (errors.length) return conflict(errors.map((e) => e.message).join(" "));

  // Ids already used by another event can't be taken over.
  const ids = sessions.map((s) => s.id);
  if (ids.length) {
    const { data: taken } = await supabaseAdmin
      .from("event_sessions")
      .select("id")
      .in("id", ids)
      .neq("event_id", id);
    if (taken?.length) return conflict("Some sessions belong to another event");
  }

  const now = new Date().toISOString();
  if (sessions.length) {
    const { error } = await supabaseAdmin.from("event_sessions").upsert(
      sessions.map((s) => ({ ...s, event_id: id, updated_at: now })),
      { onConflict: "id" }
    );
    if (error) {
      logger.error("[sessions] upsert", error.message);
      return serverError("Could not save the schedule");
    }
  }
  // Remove sessions the club deleted (after the save, so a failed save
  // never loses the old schedule).
  let del = supabaseAdmin.from("event_sessions").delete().eq("event_id", id);
  if (ids.length) del = del.not("id", "in", `(${ids.join(",")})`);
  const { error: delErr } = await del;
  if (delErr) {
    logger.error("[sessions] prune", delErr.message);
    return serverError("Saved, but removed sessions are still there");
  }

  const after = await list(id);
  return ok({
    sessions: after.data ?? [],
    issues: issues.filter((i) => i.level === "warning"),
    published_at: ev.schedule_published_at,
  });
}

const publishSchema = z.strictObject({ published: z.boolean() });

export async function PATCH(req: Request, { params }: RouteContext) {
  const { id } = await params;
  const guard = await requireEventManager(id);
  if (guard.error) return guard.error;
  const parsed = publishSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return validationError(parsed.error.issues);

  const at = parsed.data.published ? new Date().toISOString() : null;
  const { error } = await supabaseAdmin
    .from("events")
    .update({ schedule_published_at: at })
    .eq("id", id);
  if (error) {
    logger.error("[sessions] publish", error.message);
    return serverError("Could not update the schedule");
  }
  return ok({ published_at: at });
}
