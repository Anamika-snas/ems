/**
 * app/api/events/[id]/volunteers/route.ts
 *
 * Students who helped run an event, named by its club (or the admin). They
 * show on the student's activity profile; students can't add themselves.
 *   GET → { available, volunteers }   POST { roll_no, duty }   DELETE ?id=
 */

import { z } from "zod";
import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireEventManager } from "@/lib/auth/require-event-manager";
import {
  COLLEGE_EMAIL_DOMAIN,
  normalizeRoll,
  parseRoll,
} from "@/lib/college/roll";
import { eventIdSchema } from "@/lib/api/schemas";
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
const COLUMNS = "id, roll_no, name, duty, created_at";

const schema = z.strictObject({
  roll_no: z
    .string()
    .transform(normalizeRoll)
    .refine((r) => parseRoll(r) !== null, {
      message: "Roll number must look like 24R21A0501",
    }),
  duty: z.string().trim().max(120).default(""),
});

export async function GET(_req: Request, { params }: RouteContext) {
  const { id } = await params;
  const guard = await requireEventManager(id, { readOnly: true });
  if (guard.error) return guard.error;
  const { data, error } = await supabaseAdmin
    .from("event_volunteers")
    .select(COLUMNS)
    .eq("event_id", id)
    .order("created_at");
  if (error) return ok({ available: false, volunteers: [] });
  return ok({ available: true, volunteers: data ?? [] });
}

export async function POST(req: Request, { params }: RouteContext) {
  const { id } = await params;
  const guard = await requireEventManager(id);
  if (guard.error) return guard.error;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return validationError(parsed.error.issues);
  const { roll_no, duty } = parsed.data;
  const { data: user } = await supabaseAdmin
    .from("users")
    .select("full_name")
    .eq("email", `${roll_no.toLowerCase()}@${COLLEGE_EMAIL_DOMAIN}`)
    .maybeSingle();
  const { data, error } = await supabaseAdmin
    .from("event_volunteers")
    .insert({
      event_id: id,
      roll_no,
      duty,
      name: user?.full_name ?? null,
      added_by: guard.manager.userId,
    })
    .select(COLUMNS)
    .single();
  if (error) {
    if (error.code === "23505") return conflict("Already on the list.");
    logger.error("[volunteers]", error.message);
    return serverError("Could not add the volunteer");
  }
  return created({ volunteer: data });
}

export async function DELETE(req: Request, { params }: RouteContext) {
  const { id } = await params;
  const guard = await requireEventManager(id);
  if (guard.error) return guard.error;
  const vid = new URL(req.url).searchParams.get("id") ?? "";
  if (!eventIdSchema.safeParse(vid).success) return badRequest("Invalid id");
  const { data, error } = await supabaseAdmin
    .from("event_volunteers")
    .delete()
    .eq("id", vid)
    .eq("event_id", id)
    .select("id");
  if (error) return serverError("Could not remove the volunteer");
  if (!data?.length) return notFound("Not on the list");
  return ok({ id: vid });
}
