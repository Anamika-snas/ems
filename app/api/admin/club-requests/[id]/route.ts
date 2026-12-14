/**
 * app/api/admin/club-requests/[id]/route.ts
 *
 * PATCH → the admin decides a club request.
 *   { action: "approve", email, password?, note? }
 *       makes the club and its login (same as "Add club"), links it to the
 *       request; the club starts active
 *   { action: "reject", note }   a reason is required
 * Only a pending request can be decided.
 */

import { z } from "zod";
import { audit } from "@/lib/audit/log";
import logger from "@/lib/logger";
import { requireAdmin } from "@/lib/auth/require-admin";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { createClubAccount } from "@/lib/admin/create-club";
import { eventIdSchema } from "@/lib/api/schemas";
import {
  badRequest,
  conflict,
  notFound,
  ok,
  serverError,
  validationError,
} from "@/lib/api/response";

type RouteContext = { params: Promise<{ id: string }> };

const schema = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("approve"),
    email: z.string().trim().toLowerCase().email("Invalid login email"),
    password: z.string().min(8).max(128).optional(),
    note: z.string().trim().max(1000).optional(),
  }),
  z.strictObject({
    action: z.literal("reject"),
    note: z.string().trim().min(3, "Give a reason").max(1000),
  }),
]);

export async function PATCH(req: Request, { params }: RouteContext) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;
  const { id } = await params;
  if (!eventIdSchema.safeParse(id).success)
    return badRequest("Invalid request");

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return validationError(parsed.error.issues);
  const b = parsed.data;

  const { data: request, error } = await supabaseAdmin
    .from("club_requests")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) return serverError("Could not load the request");
  if (!request) return notFound("Request not found");
  if (request.status !== "pending") return conflict("Already decided");

  const now = new Date().toISOString();
  let clubId: string | null = null;
  if (b.action === "approve") {
    const made = await createClubAccount({
      name: request.name,
      email: b.email,
      password: b.password,
      about: String(request.description ?? "").slice(0, 500),
    });
    if (made.error) return made.error;
    clubId = made.club.id;
  }

  // Only flip a still-pending row, so two admins can't both decide it.
  const { data: saved, error: upErr } = await supabaseAdmin
    .from("club_requests")
    .update({
      status: b.action === "approve" ? "approved" : "rejected",
      review_note: b.note || null,
      reviewed_by: guard.admin.id,
      reviewed_at: now,
      club_id: clubId,
    })
    .eq("id", id)
    .eq("status", "pending")
    .select("id, status")
    .maybeSingle();
  if (upErr) {
    logger.error("[admin/club-requests] decide:", upErr.message);
    return serverError("Could not save the decision");
  }
  if (!saved) return conflict("Someone else decided this request first");

  await audit({
    actor: { ...guard.admin, role: "admin" },
    action: `club_request.${b.action}`,
    entity: "club",
    entityId: clubId ?? id,
    details: { name: request.name, note: b.note ?? null, request_id: id },
  });
  return ok({ request: saved, club_id: clubId });
}
