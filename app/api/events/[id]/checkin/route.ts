/**
 * app/api/events/[id]/checkin/route.ts
 *
 * Check a registered student in. Club that runs the event or the admin.
 *   POST { token }            → from a scanned QR code (method "qr")
 *   POST { registration_id }  → by hand from the participant list
 *
 * Only confirmed registrations of this event are accepted. A second scan
 * returns 409 with the first check-in time and adds nothing. Every scan,
 * accepted or not, goes to the audit log.
 */

import { z } from "zod";
import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireEventManager } from "@/lib/auth/require-event-manager";
import { readCheckinToken } from "@/lib/events/checkin-token";
import { logAttendance } from "@/lib/events/attendance-log";
import { rollFromEmail, studentDetails } from "@/lib/college/roll";
import { statusOf } from "@/lib/events/live-stats";
import { notifyEmails } from "@/lib/notifications";
import {
  badRequest,
  conflict,
  created,
  notFound,
  serverError,
  validationError,
} from "@/lib/api/response";

type RouteContext = { params: Promise<{ id: string }> };

const bodySchema = z.union([
  z.strictObject({ token: z.string().trim().min(10).max(200) }),
  z.strictObject({ registration_id: z.uuid() }),
]);

export async function POST(req: Request, { params }: RouteContext) {
  const { id } = await params;
  const guard = await requireEventManager(id);
  if (guard.error) return guard.error;
  const actor = guard.manager.userId;

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return validationError(parsed.error.issues);
  const method = "token" in parsed.data ? "qr" : "manual";

  const regId =
    "token" in parsed.data
      ? readCheckinToken(id, parsed.data.token)
      : parsed.data.registration_id;
  if (!regId) {
    await logAttendance({
      event_id: id,
      action: "rejected_scan",
      actor_id: actor,
      method,
      detail: "Code is not a pass for this event",
    });
    return badRequest("This code isn't a pass for this event.");
  }

  const { data: reg } = await supabaseAdmin
    .from("event_participants")
    .select("*")
    .eq("id", regId)
    .eq("event_id", id)
    .maybeSingle();
  if (!reg) {
    await logAttendance({
      event_id: id,
      action: "rejected_scan",
      actor_id: actor,
      method,
      detail: "Registration not found (cancelled?)",
    });
    return notFound("No registration found. It may have been cancelled.");
  }
  const status = statusOf(reg);
  if (status !== "confirmed") {
    await logAttendance({
      event_id: id,
      action: "rejected_scan",
      actor_id: actor,
      participant_id: reg.id,
      method,
      name: reg.name,
      detail: `Registration is ${status}`,
    });
    return conflict(
      status === "waitlist"
        ? `${reg.name} is on the waitlist, not confirmed.`
        : status === "pending"
          ? `${reg.name}'s registration is still pending.`
          : `${reg.name}'s registration was rejected.`
    );
  }

  const email = String(reg.email).toLowerCase();
  const already = async () => {
    const { data } = await supabaseAdmin
      .from("event_attendance")
      .select("id, created_at")
      .eq("event_id", id)
      .or(`participant_id.eq.${reg.id},email.eq."${email.replace(/"/g, "")}"`)
      .order("created_at")
      .limit(1)
      .maybeSingle();
    return data;
  };
  const duplicate = async (first: { id: string; created_at: string }) => {
    await logAttendance({
      event_id: id,
      action: "duplicate_scan",
      actor_id: actor,
      participant_id: reg.id,
      attendance_id: first.id,
      method,
      name: reg.name,
    });
    return conflict(
      `${reg.name} already checked in at ${new Date(first.created_at).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" })}.`
    );
  };

  const first = await already();
  if (first) return duplicate(first);

  const { data: ev } = await supabaseAdmin
    .from("events")
    .select("name, start_datetime")
    .eq("id", id)
    .maybeSingle();
  const roll = reg.roll_no || rollFromEmail(email);
  const row = {
    event_id: id,
    participant_id: reg.id,
    name: reg.name,
    roll_no: roll || null,
    email,
    section: reg.section ?? null,
    ...studentDetails(
      { roll_no: roll, branch: reg.branch, year_of_study: reg.year_of_study },
      ev?.start_datetime ? new Date(ev.start_datetime) : new Date()
    ),
  };

  let ins = await supabaseAdmin
    .from("event_attendance")
    .insert({ ...row, method, checked_in_by: actor })
    .select("id, created_at")
    .single();
  // Before the check-in migration the extra columns don't exist yet.
  if (ins.error && /method|checked_in_by/.test(ins.error.message))
    ins = await supabaseAdmin
      .from("event_attendance")
      .insert(row)
      .select("id, created_at")
      .single();
  if (ins.error) {
    // Lost a race with another scanner: the unique index caught it.
    if (ins.error.code === "23505") {
      const f = await already();
      if (f) return duplicate(f);
    }
    logger.error("[checkin] insert", ins.error.message);
    return serverError("Could not check in");
  }

  await logAttendance({
    event_id: id,
    action: method === "qr" ? "check_in" : "manual_add",
    actor_id: actor,
    participant_id: reg.id,
    attendance_id: ins.data.id,
    method,
    name: reg.name,
  });
  await notifyEmails([email], {
    kind: "checkin",
    title: `You're checked in${ev?.name ? ` to ${ev.name}` : ""}`,
    body: "Your attendance is marked.",
    href: "/bookings",
    event_id: id,
    dedupe_key: `checkin:${id}`,
  });
  return created({
    attendee: {
      id: ins.data.id,
      name: reg.name,
      roll_no: roll ?? null,
      at: ins.data.created_at,
    },
  });
}
