/**
 * app/api/clubs/[id]/apply/route.ts
 *
 * Applying to join a club that recruits by application
 * (clubs.join_mode = 'apply').
 *   GET    → { mode, open, note, closes_at, application } (the caller's
 *            latest application, if they are a student)
 *   POST   { message } → apply (one open application per club)
 *   DELETE → withdraw the open application
 */

import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getActor } from "@/lib/auth/actor";
import { requireStudent } from "@/lib/auth/require-student";
import { loadStudentProfile } from "@/lib/college/student-profile";
import { eventIdSchema } from "@/lib/api/schemas";
import { applicationsOpen, applySchema } from "@/lib/student/schemas";
import {
  badRequest,
  conflict,
  created,
  notFound,
  ok,
  serverError,
  validationError,
} from "@/lib/api/response";

type RouteContext = { params: Promise<{ id: string }> };
const COLUMNS = "id, status, message, review_note, created_at, reviewed_at";

async function loadClub(id: string) {
  if (!eventIdSchema.safeParse(id).success) return null;
  const { data } = await supabaseAdmin
    .from("clubs")
    .select("*")
    .eq("id", id)
    .eq("is_active", true)
    .maybeSingle();
  return data;
}

export async function GET(_req: Request, { params }: RouteContext) {
  const { id } = await params;
  const club = await loadClub(id);
  if (!club) return notFound("Club not found");
  const actor = await getActor();
  const { data } =
    actor?.role === "student"
      ? await supabaseAdmin
          .from("club_applications")
          .select(COLUMNS)
          .eq("club_id", id)
          .eq("user_id", actor.id)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle()
      : { data: null };
  return ok({
    // Before the student portal migration every club is open to join.
    mode: club.join_mode ?? "open",
    open: applicationsOpen(club),
    note: club.recruitment_note ?? null,
    closes_at: club.recruitment_closes_at ?? null,
    application: data,
  });
}

export async function POST(req: Request, { params }: RouteContext) {
  const guard = await requireStudent();
  if (guard.error) return guard.error;
  const { id } = await params;
  const club = await loadClub(id);
  if (!club) return notFound("Club not found");
  if (!applicationsOpen(club))
    return conflict("This club isn't taking applications right now.");
  const parsed = applySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return validationError(parsed.error.issues);

  const { data: member } = await supabaseAdmin
    .from("club_members")
    .select("id")
    .eq("club_id", id)
    .eq("user_id", guard.student.id)
    .eq("status", "active")
    .maybeSingle();
  if (member) return conflict("You're already a member of this club.");

  const p = await loadStudentProfile(guard.student.email);
  const { data, error } = await supabaseAdmin
    .from("club_applications")
    .insert({
      club_id: id,
      user_id: guard.student.id,
      email: guard.student.email,
      name: p.name,
      roll_no: p.roll_no,
      message: parsed.data.message,
    })
    .select(COLUMNS)
    .single();
  if (error) {
    // The unique index allows one open application per club.
    if (error.code === "23505")
      return conflict("You already applied. The club will get back to you.");
    logger.error("[apply]", error.message);
    return serverError("Could not send your application");
  }
  return created({ application: data });
}

export async function DELETE(_req: Request, { params }: RouteContext) {
  const guard = await requireStudent();
  if (guard.error) return guard.error;
  const { id } = await params;
  if (!eventIdSchema.safeParse(id).success) return badRequest("Invalid club");
  const { data, error } = await supabaseAdmin
    .from("club_applications")
    .update({ status: "withdrawn" })
    .eq("club_id", id)
    .eq("user_id", guard.student.id)
    .in("status", ["submitted", "under_review"])
    .select("id");
  if (error) return serverError("Could not withdraw");
  if (!data?.length) return notFound("No open application");
  return ok({ withdrawn: true });
}
