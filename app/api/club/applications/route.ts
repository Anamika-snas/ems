/**
 * app/api/club/applications/route.ts
 *
 * Membership applications to the signed-in club.
 *   GET   → { available, applications }
 *   PATCH { id, status: under_review | accepted | rejected, note? }
 *         → accepting adds the student to the club's members
 * The student is told about every decision.
 */

import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireClub } from "@/lib/auth/require-club";
import { isMissing } from "@/lib/auth/require-staff";
import { audit } from "@/lib/audit/log";
import { clubHref } from "@/components/discover/types";
import { studentDetails } from "@/lib/college/roll";
import { notifyUsers } from "@/lib/notifications";
import { decideApplicationSchema } from "@/lib/student/schemas";
import {
  conflict,
  notFound,
  ok,
  serverError,
  validationError,
} from "@/lib/api/response";

export async function GET() {
  const guard = await requireClub();
  if (guard.error) return guard.error;
  const { data, error } = await supabaseAdmin
    .from("club_applications")
    .select(
      "id, name, email, roll_no, message, status, review_note, created_at, reviewed_at"
    )
    .eq("club_id", guard.club.id)
    .neq("status", "withdrawn")
    .order("created_at", { ascending: false })
    .limit(1000);
  if (error) {
    if (isMissing(error.code))
      return ok({ available: false, applications: [] });
    logger.error("[club/applications]", error.message);
    return serverError("Could not load applications");
  }
  return ok({
    available: true,
    applications: (data ?? []).map((a) => ({
      ...a,
      ...studentDetails({ roll_no: a.roll_no }),
    })),
  });
}

export async function PATCH(req: Request) {
  const guard = await requireClub();
  if (guard.error) return guard.error;
  const parsed = decideApplicationSchema.safeParse(
    await req.json().catch(() => null)
  );
  if (!parsed.success) return validationError(parsed.error.issues);
  const { id, status, note } = parsed.data;
  const clubId = guard.club.id;

  const { data: app } = await supabaseAdmin
    .from("club_applications")
    .select("id, user_id, email, name, status, clubs(name)")
    .eq("id", id)
    .eq("club_id", clubId)
    .maybeSingle();
  if (!app) return notFound("Application not found");

  // Only an open application can be decided, so a double click or a
  // withdrawal in the meantime changes nothing.
  const { data: saved, error } = await supabaseAdmin
    .from("club_applications")
    .update({
      status,
      review_note: note || null,
      reviewed_by: clubId,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", id)
    .in("status", ["submitted", "under_review"])
    .select("id")
    .maybeSingle();
  if (error) {
    logger.error("[club/applications] decide:", error.message);
    return serverError("Could not save the decision");
  }
  if (!saved) return conflict("This application is already closed.");

  if (status === "accepted") {
    const { error: addErr } = await supabaseAdmin.from("club_members").upsert(
      {
        club_id: clubId,
        user_id: app.user_id,
        email: app.email,
        name: app.name,
        status: "active",
        joined_at: new Date().toISOString(),
      },
      { onConflict: "club_id,user_id" }
    );
    if (addErr) {
      logger.error("[club/applications] add member:", addErr.message);
      // Open it again so the club can retry.
      await supabaseAdmin
        .from("club_applications")
        .update({ status: app.status, reviewed_at: null, reviewed_by: null })
        .eq("id", id);
      return serverError("Could not add the member. Try again.");
    }
  }

  const club = Array.isArray(app.clubs) ? app.clubs[0] : app.clubs;
  const name = (club as { name?: string } | null)?.name ?? "The club";
  await notifyUsers([app.user_id], {
    kind: "recruitment",
    title:
      status === "accepted"
        ? `You're in: ${name} accepted your application`
        : status === "rejected"
          ? `${name} didn't accept your application`
          : `${name} is reviewing your application`,
    body: note ?? "",
    href: clubHref(name),
    club_id: clubId,
    dedupe_key: `application:${id}:${status}`,
  });
  await audit({
    actor: guard.club,
    action: `club_application.${status}`,
    entity: "club",
    entityId: clubId,
    details: { application_id: id, student: app.email, note: note ?? null },
  });
  return ok({ id, status });
}
