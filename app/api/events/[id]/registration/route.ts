/**
 * app/api/events/[id]/registration/route.ts
 *
 * Student registration for one event.
 *   GET    → passes on sale, seats left, and the caller's registration (if any)
 *   POST   → register the signed-in user (body: { ticket_id? })
 *   DELETE → cancel the signed-in user's registration
 *
 * Seat checks and writes happen inside the Postgres functions
 * register_for_event / cancel_event_registration
 * (supabase/migrations/20261123010000_event_registration.sql), which lock the
 * event row so the last seat cannot be sold twice.
 */

import logger from "@/lib/logger";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getActor } from "@/lib/auth/actor";
import { isLive } from "@/lib/events/visibility";
import {
  cancellationRule,
  type CancellationRule,
} from "@/lib/events/cancellation";
import { notifyUsers } from "@/lib/notifications";
import { attendedAt } from "@/lib/student/records";
import {
  loadStudentProfile,
  participantDetails,
  saveParticipantDetails,
  type StudentProfile,
} from "@/lib/college/student-profile";
import {
  checkRegistration,
  type RegistrationCheck,
} from "@/lib/events/registration-rules";
import { eventIdSchema, eventRegistrationSchema } from "@/lib/api/schemas";
import {
  badRequest,
  conflict,
  created,
  forbidden,
  notFound,
  ok,
  serverError,
  unauthorized,
  validationError,
} from "@/lib/api/response";

type RouteContext = { params: Promise<{ id: string }> };

export interface RegistrationPass {
  id: string;
  name: string;
  ticket_class: string;
  price: number;
  inclusions: string[];
  remaining: number;
}

export interface MyRegistration {
  id: string;
  pass_type: string;
  registration_status: string;
  registration_date: string;
  ticket_id: string | null;
}

export interface RegistrationInfo {
  passes: RegistrationPass[];
  /** Seat limit for events without tickets; null = unlimited. */
  capacity: { limit: number | null; taken: number };
  registration: MyRegistration | null;
  /** Window, seats and year/branch rules for the caller. */
  check: RegistrationCheck;
  /** The signed-in student's details (roll, branch…) for the form. */
  profile: StudentProfile | null;
  /** May the caller cancel their registration, and until when. */
  cancellation: CancellationRule;
}

/** Messages raised by the SQL functions → HTTP responses. */
function mapDbError(message: string) {
  if (message.includes("EVENT_NOT_FOUND")) return notFound("Event not found");
  if (message.includes("EVENT_NOT_OPEN"))
    return conflict("Registration is not open for this event");
  if (message.includes("EVENT_ENDED")) return conflict("This event has ended");
  if (message.includes("TICKET_REQUIRED"))
    return badRequest("Choose a pass to register");
  if (message.includes("TICKET_NOT_FOUND"))
    return badRequest("That pass is not available for this event");
  return null;
}

async function readEventId(ctx: RouteContext) {
  const { id } = await ctx.params;
  const parsed = eventIdSchema.safeParse(id);
  return parsed.success ? parsed.data : null;
}

export async function GET(_req: Request, ctx: RouteContext) {
  const eventId = await readEventId(ctx);
  if (!eventId) return badRequest("Invalid event id");

  const session = await getServerSession(authOptions);
  const email = session?.user?.email?.trim().toLowerCase() ?? null;
  // Clubs, faculty and the admin see the event but can't register.
  const actor = email ? await getActor() : null;
  // The student's own college details, to prefill the form.
  const profile: StudentProfile | null =
    email && actor?.role === "student"
      ? await loadStudentProfile(email).catch(() => null)
      : null;

  try {
    const [eventRes, ticketsRes, takenRes, mineRes] = await Promise.all([
      supabaseAdmin.from("events").select("*").eq("id", eventId).maybeSingle(),
      supabaseAdmin
        .from("event_tickets")
        .select(
          "id, name, ticket_class, price, inclusions, available_quantity, sold_quantity"
        )
        .eq("event_id", eventId)
        .order("price", { ascending: true }),
      supabaseAdmin
        .from("event_participants")
        .select("id", { count: "exact", head: true })
        .eq("event_id", eventId)
        .neq("pass_type", "waitlist"),
      email
        ? supabaseAdmin
            .from("event_participants")
            .select(
              "id, pass_type, registration_status, registration_date, ticket_id"
            )
            .eq("event_id", eventId)
            .eq("email", email)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);

    const failed = [eventRes, ticketsRes, takenRes, mineRes].find(
      (r) => r.error
    );
    if (failed?.error) {
      logger.error("[registration] read error:", failed.error.message);
      return serverError("Could not load registration details");
    }
    if (!eventRes.data) return notFound("Event not found");
    // Drafts and unapproved events stay private to their managers.
    if (!isLive(eventRes.data)) {
      const actorNow = email ? await getActor() : null;
      const ev = eventRes.data;
      const manager =
        actorNow?.role === "admin" ||
        (actorNow?.role === "club" && ev.club_id === actorNow.id) ||
        (actorNow?.role === "faculty" && ev.hosted === "iic");
      if (!manager) return notFound("Event not found");
    }

    const limit = Number(eventRes.data.estimated_participants) || 0;
    const info: RegistrationInfo = {
      passes: (ticketsRes.data ?? []).map((t) => ({
        id: t.id,
        name: t.name,
        ticket_class: t.ticket_class,
        price: Number(t.price) || 0,
        inclusions: t.inclusions ?? [],
        remaining: Math.max(
          (t.available_quantity ?? 0) - (t.sold_quantity ?? 0),
          0
        ),
      })),
      capacity: { limit: limit > 0 ? limit : null, taken: takenRes.count ?? 0 },
      registration: (mineRes.data as MyRegistration | null) ?? null,
      check: checkRegistration(
        eventRes.data,
        email
          ? { email, role: actor?.role, departmentId: profile?.department_id }
          : null,
        takenRes.count ?? 0
      ),
      profile,
      cancellation: cancellationRule(
        eventRes.data,
        !!(email && mineRes.data && (await attendedAt(eventId, email)))
      ),
    };
    return ok(info);
  } catch (err) {
    logger.error("[registration] GET unexpected error:", err);
    return serverError();
  }
}

export async function POST(req: Request, ctx: RouteContext) {
  const session = await getServerSession(authOptions);
  const email = session?.user?.email;
  if (!email) return unauthorized("Sign in to register");
  const actor = await getActor();
  if (!actor) return unauthorized("Sign in to register");
  if (actor.role !== "student") {
    return forbidden(
      "Only students can register. Sign in with a student account."
    );
  }

  const eventId = await readEventId(ctx);
  if (!eventId) return badRequest("Invalid event id");

  let body: unknown = {};
  try {
    const text = await req.text();
    body = text ? JSON.parse(text) : {};
  } catch {
    return badRequest("Request body must be valid JSON");
  }
  const parsed = eventRegistrationSchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error.issues);

  // Window, seat limit and year/branch rules (lib/events/registration-rules).
  // Someone already registered just gets their registration back.
  const [{ data: ev }, { data: mine }, { count }] = await Promise.all([
    supabaseAdmin.from("events").select("*").eq("id", eventId).maybeSingle(),
    supabaseAdmin
      .from("event_participants")
      .select("id")
      .eq("event_id", eventId)
      .eq("email", email.trim().toLowerCase())
      .maybeSingle(),
    supabaseAdmin
      .from("event_participants")
      .select("id", { count: "exact", head: true })
      .eq("event_id", eventId)
      .neq("pass_type", "waitlist"),
  ]);
  if (!ev) return notFound("Event not found");
  // Every registration carries a valid college roll number.
  const profile = await loadStudentProfile(email);
  if (!profile.roll_no) {
    return conflict(
      "Register with your college account (roll number email, like 24r21a0501@mlrit.ac.in)."
    );
  }
  const details = participantDetails(profile, parsed.data.details);
  if (!details.phone) return badRequest("Add your contact number.");
  if (ev.participation === "team") {
    return conflict("This is a team event. Create a team or join one.");
  }
  if (!mine) {
    const check = checkRegistration(
      ev,
      { email, departmentId: profile.department_id },
      count ?? 0
    );
    if (!check.ok) return conflict(check.reason);
  }

  const { data, error } = await supabaseAdmin.rpc("register_for_event", {
    p_event_id: eventId,
    p_name: details.name,
    p_email: email,
    p_ticket_id: parsed.data.ticket_id ?? null,
  });

  if (error) {
    const mapped = mapDbError(error.message);
    if (mapped) return mapped;
    logger.error("[registration] register error:", error.message);
    return serverError("Could not register. Please try again.");
  }

  const row = (Array.isArray(data) ? data[0] : data) as
    (MyRegistration & { already_registered: boolean }) | undefined;
  if (!row) return serverError("Could not register. Please try again.");

  await saveParticipantDetails(eventId, email, details, parsed.data.details);

  const { already_registered, ...registration } = row;
  if (!already_registered) {
    const waiting = row.pass_type === "waitlist";
    const confirmed = !waiting && row.registration_status === "approved";
    await notifyUsers([actor.id], {
      kind: "registration",
      title: waiting
        ? `You're on the waitlist for ${ev.name}`
        : confirmed
          ? `You're registered for ${ev.name}`
          : `Registration received for ${ev.name}`,
      body: waiting
        ? "We'll tell you if a seat opens up."
        : confirmed
          ? "Your entry pass is ready under My registrations."
          : "The organizers will confirm it.",
      href: "/bookings",
      event_id: eventId,
      dedupe_key: `reg:${row.id}:created`,
    });
  }
  return already_registered ? ok(registration) : created(registration);
}

export async function DELETE(_req: Request, ctx: RouteContext) {
  const session = await getServerSession(authOptions);
  const email = session?.user?.email;
  if (!email) return unauthorized("Sign in to manage your registration");

  const eventId = await readEventId(ctx);
  if (!eventId) return badRequest("Invalid event id");

  // Team members leave through /api/events/[id]/teams (keeps teams whole).
  const { data: ev } = await supabaseAdmin
    .from("events")
    .select("*")
    .eq("id", eventId)
    .maybeSingle();
  const { data: inTeam } = await supabaseAdmin
    .from("event_team_members")
    .select("id")
    .eq("event_id", eventId)
    .ilike("email", email)
    .maybeSingle();
  if (ev?.participation === "team" || inTeam) {
    return conflict("You registered with a team. Leave your team instead.");
  }
  if (ev) {
    const rule = cancellationRule(ev, !!(await attendedAt(eventId, email)));
    if (!rule.ok) return conflict(rule.reason ?? "You can't cancel now.");
  }

  const { data, error } = await supabaseAdmin.rpc("cancel_event_registration", {
    p_event_id: eventId,
    p_email: email,
  });

  if (error) {
    const mapped = mapDbError(error.message);
    if (mapped) return mapped;
    logger.error("[registration] cancel error:", error.message);
    return serverError("Could not cancel. Please try again.");
  }
  if (!data) return notFound("You are not registered for this event");
  return ok({ cancelled: true });
}
