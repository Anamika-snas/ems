/**
 * app/api/events/[id]/attendance/route.ts
 *
 * Who actually came to an event. Owning club or admin only.
 *   GET    → the list
 *   POST   → add one or many people { attendees: [{ name, roll_no?, email?,
 *            participant_id? }] }. People already on the list (same roll
 *            number, email or registration) are skipped, not duplicated.
 *   PUT    → replace the whole list (an uploaded Excel sheet)
 *            { attendees: [...] }; duplicates inside the upload are dropped.
 *   DELETE → remove one entry: ?attendeeId=<uuid>
 */

import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { readAll } from "@/lib/supabase/read-all";
import { requireEventManager } from "@/lib/auth/require-event-manager";
import { rollFromEmail, studentDetails } from "@/lib/college/roll";
import { logAttendance } from "@/lib/events/attendance-log";
import {
  eventIdSchema,
  postAttendanceSchema,
  putAttendanceSchema,
} from "@/lib/api/schemas";
import {
  badRequest,
  created,
  notFound,
  ok,
  serverError,
  validationError,
} from "@/lib/api/response";
import type { Attendee } from "@/types/api";

type RouteContext = { params: Promise<{ id: string }> };

const COLUMNS =
  "id, name, roll_no, email, participant_id, branch, year_of_study, section, created_at";

/** The event's start date (for year of study), or today. */
async function eventStart(id: string) {
  const { data } = await supabaseAdmin
    .from("events")
    .select("start_datetime")
    .eq("id", id)
    .maybeSingle();
  return data?.start_datetime ? new Date(data.start_datetime) : new Date();
}

export async function GET(_req: Request, { params }: RouteContext) {
  const { id } = await params;
  const guard = await requireEventManager(id);
  if (guard.error) return guard.error;

  const { data, error } = await readAll((from, to) =>
    supabaseAdmin
      .from("event_attendance")
      .select(COLUMNS)
      .eq("event_id", id)
      .order("name", { ascending: true })
      .order("id")
      .range(from, to)
  );
  if (error) {
    logger.error("[attendance] list error:", error.message);
    return serverError("Could not load attendance");
  }
  return ok({ attendees: (data ?? []) as Attendee[] });
}

export async function POST(req: Request, { params }: RouteContext) {
  const { id } = await params;
  const guard = await requireEventManager(id);
  if (guard.error) return guard.error;

  const body = await req.json().catch(() => null);
  const parsed = postAttendanceSchema.safeParse(body ?? {});
  if (!parsed.success) return validationError(parsed.error.issues);
  const on = await eventStart(id);

  const { data: existing, error: exErr } = await readAll((from, to) =>
    supabaseAdmin
      .from("event_attendance")
      .select("roll_no, email, participant_id")
      .eq("event_id", id)
      .order("id")
      .range(from, to)
  );
  if (exErr) {
    logger.error("[attendance] read error:", exErr.message);
    return serverError("Could not save attendance");
  }

  // Registrations linked here must belong to this event.
  const linkIds = parsed.data.attendees
    .map((a) => a.participant_id)
    .filter((x): x is string => !!x);
  let validLinks = new Set<string>();
  if (linkIds.length) {
    const { data: regs } = await supabaseAdmin
      .from("event_participants")
      .select("id")
      .eq("event_id", id)
      .in("id", linkIds);
    validLinks = new Set((regs ?? []).map((r) => r.id));
  }

  const seenRoll = new Set(
    (existing ?? []).map((r) => r.roll_no?.toLowerCase()).filter(Boolean)
  );
  const seenEmail = new Set(
    (existing ?? []).map((r) => r.email?.toLowerCase()).filter(Boolean)
  );
  const seenReg = new Set(
    (existing ?? []).map((r) => r.participant_id).filter(Boolean)
  );

  const rows = [];
  let skipped = 0;
  for (const input of parsed.data.attendees) {
    // Registered students with a college email: roll comes from the email.
    const a = {
      ...input,
      roll_no: input.roll_no || rollFromEmail(input.email),
    };
    const roll = a.roll_no ? a.roll_no.toLowerCase() : null;
    const email = a.email ? a.email.toLowerCase() : null;
    const reg =
      a.participant_id && validLinks.has(a.participant_id)
        ? a.participant_id
        : null;
    if (
      (roll && seenRoll.has(roll)) ||
      (email && seenEmail.has(email)) ||
      (reg && seenReg.has(reg))
    ) {
      skipped++;
      continue;
    }
    if (roll) seenRoll.add(roll);
    if (email) seenEmail.add(email);
    if (reg) seenReg.add(reg);
    rows.push({
      event_id: id,
      name: a.name,
      roll_no: a.roll_no || null,
      email,
      participant_id: reg,
      section: a.section ?? null,
      ...studentDetails(a, on),
    });
  }

  if (rows.length) {
    const { error } = await supabaseAdmin.from("event_attendance").insert(rows);
    if (error) {
      logger.error("[attendance] insert error:", error.message);
      return serverError("Could not save attendance");
    }
    await logAttendance({
      event_id: id,
      action: "manual_add",
      actor_id: guard.manager.userId,
      method: "manual",
      name: rows.length === 1 ? rows[0].name : null,
      participant_id: rows.length === 1 ? rows[0].participant_id : null,
      detail: rows.length === 1 ? null : `${rows.length} people added`,
    });
  }

  return created({ added: rows.length, skipped });
}

export async function DELETE(req: Request, { params }: RouteContext) {
  const { id } = await params;
  const guard = await requireEventManager(id);
  if (guard.error) return guard.error;

  const attendeeId = new URL(req.url).searchParams.get("attendeeId") ?? "";
  if (!eventIdSchema.safeParse(attendeeId).success) {
    return badRequest("Invalid attendee id");
  }

  const { data, error } = await supabaseAdmin
    .from("event_attendance")
    .delete()
    .eq("id", attendeeId)
    .eq("event_id", id)
    .select("id, name, participant_id")
    .maybeSingle();
  if (error) {
    logger.error("[attendance] delete error:", error.message);
    return serverError("Could not remove the entry");
  }
  if (!data) return notFound("Entry not found");
  await logAttendance({
    event_id: id,
    action: "remove",
    actor_id: guard.manager.userId,
    attendance_id: attendeeId,
    participant_id: data.participant_id,
    name: data.name,
  });
  return ok({ id: attendeeId });
}

export async function PUT(req: Request, { params }: RouteContext) {
  const { id } = await params;
  const guard = await requireEventManager(id);
  if (guard.error) return guard.error;

  const body = await req.json().catch(() => null);
  const parsed = putAttendanceSchema.safeParse(body ?? {});
  if (!parsed.success) return validationError(parsed.error.issues);
  const on = await eventStart(id);

  // Drop duplicates inside the upload (same roll number or email).
  const seenRoll = new Set<string>();
  const seenEmail = new Set<string>();
  const rows = [];
  let skipped = 0;
  for (const input of parsed.data.attendees) {
    const a = {
      ...input,
      roll_no: input.roll_no || rollFromEmail(input.email),
    };
    const roll = a.roll_no ? a.roll_no.toLowerCase() : null;
    const email = a.email ? a.email.toLowerCase() : null;
    if ((roll && seenRoll.has(roll)) || (email && seenEmail.has(email))) {
      skipped++;
      continue;
    }
    if (roll) seenRoll.add(roll);
    if (email) seenEmail.add(email);
    rows.push({
      event_id: id,
      name: a.name,
      roll_no: a.roll_no || null,
      email,
      section: a.section ?? null,
      ...studentDetails(a, on),
    });
  }

  // Link rows to registrations by email so "Registered / Walk-in" stays right.
  const emails = rows.map((r) => r.email).filter((e): e is string => !!e);
  const regByEmail = new Map<string, string>();
  if (emails.length) {
    const { data: regs } = await supabaseAdmin
      .from("event_participants")
      .select("id, email")
      .eq("event_id", id)
      .in("email", emails);
    for (const r of regs ?? []) regByEmail.set(r.email.toLowerCase(), r.id);
  }
  const insertRows = rows.map((r) => ({
    ...r,
    participant_id: r.email ? (regByEmail.get(r.email) ?? null) : null,
  }));

  // The unique roll-number index means the old rows must go first. Keep a
  // copy and put them back if the insert fails, so nothing is lost.
  const { data: old, error: oldErr } = await readAll((from, to) =>
    supabaseAdmin
      .from("event_attendance")
      .select(
        "event_id, participant_id, name, roll_no, email, branch, year_of_study, section, created_at"
      )
      .eq("event_id", id)
      .order("id")
      .range(from, to)
  );
  if (oldErr) {
    logger.error("[attendance] read error:", oldErr.message);
    return serverError("Could not save attendance");
  }
  const { error: delErr } = await supabaseAdmin
    .from("event_attendance")
    .delete()
    .eq("event_id", id);
  if (delErr) {
    logger.error("[attendance] clear error:", delErr.message);
    return serverError("Could not save attendance");
  }
  if (insertRows.length) {
    const { error: insErr } = await supabaseAdmin
      .from("event_attendance")
      .insert(insertRows);
    if (insErr) {
      logger.error("[attendance] replace insert error:", insErr.message);
      if (old?.length) {
        await supabaseAdmin.from("event_attendance").insert(old);
      }
      return serverError("Could not save attendance; the old list was kept");
    }
  }

  await logAttendance({
    event_id: id,
    action: "import",
    actor_id: guard.manager.userId,
    method: "import",
    detail: `List replaced: ${insertRows.length} saved, ${old?.length ?? 0} before`,
  });
  return ok({ saved: insertRows.length, skipped });
}
