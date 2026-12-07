/**
 * app/api/admin/events/route.ts
 *
 * GET  → every event (any club, any status, self-hosted and IIC), newest
 *        first, with its club name and registration count.
 * POST → the admin adds an event. It is live at once ("approved") unless the
 *        admin saves it as pending. No approval step for the admin.
 */

import { audit } from "@/lib/audit/log";
import logger from "@/lib/logger";
import { requireAdmin } from "@/lib/auth/require-admin";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { adminCreateEventSchema } from "@/lib/api/schemas";
import {
  badRequest,
  created,
  ok,
  serverError,
  validationError,
} from "@/lib/api/response";

export interface AdminEvent {
  id: string;
  name: string;
  description: string | null;
  theme: string | null;
  venue: string | null;
  start_datetime: string | null;
  end_datetime: string | null;
  status: string;
  hosted: string;
  event_type: string;
  estimated_participants: number | null;
  club_id: string | null;
  club_name: string | null;
  /** Go-live time; null = live as soon as approved. */
  publish_at: string | null;
  registrations: number;
  /** Lists the club sent after the event (Results tab / Excel upload). */
  attended: number;
  winners: number;
  created_at: string;
  // Lifecycle (supabase/migrations/20261208010000_event_lifecycle.sql)
  category: string | null;
  organising_department_id: string | null;
  submitted_at: string | null;
  review_feedback: string | null;
  results_status: string | null;
  archived_at: string | null;
  registration_opens_at: string | null;
  registration_closes_at: string | null;
}

/** event_id → row count, for one of the per-event tables. */
async function countBy(table: string, ids: string[]) {
  const counts = new Map<string, number>();
  if (!ids.length) return counts;
  const { data, error } = await supabaseAdmin
    .from(table)
    .select("event_id")
    .in("event_id", ids);
  if (error) logger.warn(`[admin/events] ${table} count error:`, error.message);
  for (const r of data ?? []) {
    counts.set(r.event_id, (counts.get(r.event_id) ?? 0) + 1);
  }
  return counts;
}

// "*" so the list works before and after the lifecycle migration.
const COLUMNS = "*, clubs(name)";

export async function GET() {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;

  const { data, error } = await supabaseAdmin
    .from("events")
    .select(COLUMNS)
    .order("start_datetime", { ascending: false, nullsFirst: false });
  if (error) {
    logger.error("[admin/events] list error:", error.message);
    return serverError("Could not load events");
  }

  // Per-event counts, one query per table, grouped here.
  const ids = (data ?? []).map((e) => e.id);
  const [counts, attended, winners] = await Promise.all([
    countBy("event_participants", ids),
    countBy("event_attendance", ids),
    countBy("event_winners", ids),
  ]);

  const events: AdminEvent[] = (data ?? []).map((e) => {
    const club = Array.isArray(e.clubs) ? e.clubs[0] : e.clubs;
    return {
      id: e.id,
      name: e.name,
      description: e.description,
      theme: e.theme,
      venue: e.venue,
      start_datetime: e.start_datetime,
      end_datetime: e.end_datetime,
      status: e.status,
      hosted: e.hosted,
      event_type: e.event_type,
      estimated_participants: e.estimated_participants,
      club_id: e.club_id,
      club_name: (club as { name?: string } | null)?.name ?? null,
      publish_at: e.publish_at ?? null,
      registrations: counts.get(e.id) ?? 0,
      attended: attended.get(e.id) ?? 0,
      winners: winners.get(e.id) ?? 0,
      created_at: e.created_at,
      category: e.category ?? null,
      organising_department_id: e.organising_department_id ?? null,
      submitted_at: e.submitted_at ?? null,
      review_feedback: e.review_feedback ?? null,
      results_status: e.results_status ?? null,
      archived_at: e.archived_at ?? null,
      registration_opens_at: e.registration_opens_at ?? null,
      registration_closes_at: e.registration_closes_at ?? null,
    };
  });
  return ok({ events });
}

export async function POST(req: Request) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;

  const body = await req.json().catch(() => null);
  const parsed = adminCreateEventSchema.safeParse(body ?? {});
  if (!parsed.success) return validationError(parsed.error.issues);
  const v = parsed.data;

  if (v.club_id) {
    const { data: club } = await supabaseAdmin
      .from("clubs")
      .select("id")
      .eq("id", v.club_id)
      .maybeSingle();
    if (!club) return badRequest("That club does not exist");
  }

  const { data, error } = await supabaseAdmin
    .from("events")
    .insert({
      name: v.name,
      description: v.description ?? null,
      additional_details: v.description ?? null,
      theme: v.theme ?? null,
      venue: v.venue ?? null,
      start_datetime: v.start_datetime,
      end_datetime: v.end_datetime,
      club_id: v.club_id ?? null,
      event_type: v.event_type,
      estimated_participants: v.estimated_participants ?? null,
      publish_at: v.publish_at ?? null,
      status: v.status,
      hosted: "self",
    })
    .select("id")
    .single();
  if (error) {
    logger.error("[admin/events] insert error:", error.message);
    return serverError("Could not add the event");
  }

  await audit({
    actor: { ...guard.admin, role: "admin" },
    action: "event.create",
    entity: "event",
    entityId: data.id,
    details: { name: v.name },
  });
  return created({ id: data.id });
}
