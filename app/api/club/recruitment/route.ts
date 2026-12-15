/**
 * app/api/club/recruitment/route.ts
 *
 * How students join the signed-in club: at once (open), by application
 * (apply) or not now (closed).
 *   GET → current setting    PATCH { join_mode, recruitment_note,
 *                                    recruitment_closes_at }
 * Opening applications tells the club's followers.
 */

import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireClub } from "@/lib/auth/require-club";
import { audit } from "@/lib/audit/log";
import { clubHref } from "@/components/discover/types";
import { notifyClubAudience } from "@/lib/notifications";
import { applicationsOpen, recruitmentSchema } from "@/lib/student/schemas";
import {
  badRequest,
  ok,
  serverError,
  validationError,
} from "@/lib/api/response";

const pick = (c: Record<string, unknown>) => ({
  join_mode: c.join_mode ?? "open",
  recruitment_note: c.recruitment_note ?? null,
  recruitment_closes_at: c.recruitment_closes_at ?? null,
});

async function load(id: string) {
  const { data } = await supabaseAdmin
    .from("clubs")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  return data;
}

export async function GET() {
  const guard = await requireClub();
  if (guard.error) return guard.error;
  const club = await load(guard.club.id);
  if (!club) return serverError("Could not load your club");
  return ok({ available: "join_mode" in club, ...pick(club) });
}

export async function PATCH(req: Request) {
  const guard = await requireClub();
  if (guard.error) return guard.error;
  const parsed = recruitmentSchema.safeParse(
    await req.json().catch(() => null)
  );
  if (!parsed.success) return validationError(parsed.error.issues);
  const closes = parsed.data.recruitment_closes_at;
  if (
    parsed.data.join_mode === "apply" &&
    closes &&
    Date.parse(closes) <= Date.now()
  )
    return badRequest("The closing date must be in the future.");

  const before = await load(guard.club.id);
  if (!before) return serverError("Could not load your club");
  const { error } = await supabaseAdmin
    .from("clubs")
    .update(parsed.data)
    .eq("id", guard.club.id);
  if (error) {
    logger.error("[club/recruitment]", error.message);
    return serverError("Could not save");
  }
  if (!applicationsOpen(before) && applicationsOpen(parsed.data)) {
    await notifyClubAudience(guard.club.id, {
      kind: "recruitment",
      title: `${before.name} is recruiting`,
      body: parsed.data.recruitment_note ?? "Applications are open.",
      href: clubHref(before.name),
      dedupe_key: `recruit:${guard.club.id}:${new Date().toISOString().slice(0, 10)}`,
    });
  }
  await audit({
    actor: guard.club,
    action: "club.recruitment",
    entity: "club",
    entityId: guard.club.id,
    details: { before: pick(before), after: parsed.data },
  });
  return ok(parsed.data);
}
