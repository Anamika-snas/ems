/**
 * app/api/events/[id]/winners/route.ts
 *
 * GET → winners of an event.
 *       The owning club and the admin get everything, roll numbers included.
 *       Everyone else gets name, prize, position and team only, and only for
 *       approved (public) events.
 * PUT → the owning club or the admin replaces the whole list.
 *       Body: { winners: [{ position, prize?, name, roll_no?, team_name? }] }
 */

import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireEventManager } from "@/lib/auth/require-event-manager";
import { isLive } from "@/lib/events/visibility";
import { studentDetails } from "@/lib/college/roll";
import { eventIdSchema, putWinnersSchema } from "@/lib/api/schemas";
import {
  badRequest,
  notFound,
  ok,
  serverError,
  validationError,
} from "@/lib/api/response";

type RouteContext = { params: Promise<{ id: string }> };

export interface Winner {
  id: string;
  position: number;
  prize: string | null;
  name: string;
  roll_no?: string | null;
  team_name: string | null;
  branch?: string | null;
  year_of_study?: number | null;
  section?: string | null;
}

export async function GET(_req: Request, { params }: RouteContext) {
  const { id } = await params;
  if (!eventIdSchema.safeParse(id).success) return badRequest("Invalid event id");

  // Managers see roll numbers; this does not fail the request for others.
  const guard = await requireEventManager(id);
  const full = !guard.error;

  if (!full) {
    const { data: ev } = await supabaseAdmin
      .from("events")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (!ev || !isLive(ev)) return notFound("Event not found");
  }

  const { data, error } = await supabaseAdmin
    .from("event_winners")
    .select(
      full
        ? "id, position, prize, name, roll_no, team_name, branch, year_of_study, section"
        : "id, position, prize, name, team_name, branch"
    )
    .eq("event_id", id)
    .order("position", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    logger.error("[winners] list error:", error.message);
    return serverError("Could not load winners");
  }
  return ok({ winners: (data ?? []) as unknown as Winner[], canEdit: full });
}

export async function PUT(req: Request, { params }: RouteContext) {
  const { id } = await params;
  const guard = await requireEventManager(id);
  if (guard.error) return guard.error;

  const body = await req.json().catch(() => null);
  const parsed = putWinnersSchema.safeParse(body ?? {});
  if (!parsed.success) return validationError(parsed.error.issues);

  // Year of study is worked out as of the event's date.
  const eventDate = await eventStart(id);

  // Insert the new list first, then drop the old rows, so a failed save
  // never leaves the event with no winners.
  const { data: old, error: oldErr } = await supabaseAdmin
    .from("event_winners")
    .select("id")
    .eq("event_id", id);
  if (oldErr) {
    logger.error("[winners] read error:", oldErr.message);
    return serverError("Could not save winners");
  }

  if (parsed.data.winners.length) {
    const { error: insErr } = await supabaseAdmin.from("event_winners").insert(
      parsed.data.winners.map((w) => ({
        event_id: id,
        position: w.position,
        prize: w.prize ?? null,
        name: w.name,
        roll_no: w.roll_no || null,
        team_name: w.team_name ?? null,
        section: w.section ?? null,
        ...studentDetails(w, eventDate),
      }))
    );
    if (insErr) {
      logger.error("[winners] insert error:", insErr.message);
      return serverError("Could not save winners");
    }
  }

  const oldIds = (old ?? []).map((r) => r.id);
  if (oldIds.length) {
    const { error: delErr } = await supabaseAdmin
      .from("event_winners")
      .delete()
      .in("id", oldIds);
    if (delErr) {
      logger.error("[winners] cleanup error:", delErr.message);
      return serverError("Saved, but old entries could not be cleared");
    }
  }

  return ok({ saved: parsed.data.winners.length });
}

/** The event's start date (for year of study), or today. */
async function eventStart(id: string) {
  const { data } = await supabaseAdmin
    .from("events")
    .select("start_datetime")
    .eq("id", id)
    .maybeSingle();
  return data?.start_datetime ? new Date(data.start_datetime) : new Date();
}
