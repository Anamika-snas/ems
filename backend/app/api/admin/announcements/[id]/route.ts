/**
 * app/api/admin/announcements/[id]/route.ts
 *
 * PATCH → edit, hide or show any announcement (college-wide or a club's).
 */

import logger from "@/lib/logger";
import { requireAdmin } from "@/lib/auth/require-admin";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { eventIdSchema, updateAnnouncementSchema } from "@/lib/api/schemas";
import { audit } from "@/lib/audit/log";
import { ANNOUNCEMENT_COLUMNS, toAnnouncements } from "@/lib/announcements";
import {
  badRequest,
  notFound,
  ok,
  serverError,
  validationError,
} from "@/lib/api/response";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: RouteContext) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;
  const { id } = await params;
  if (!eventIdSchema.safeParse(id).success) return badRequest("Invalid id");
  const parsed = updateAnnouncementSchema.safeParse(
    (await req.json().catch(() => null)) ?? {}
  );
  if (!parsed.success) return validationError(parsed.error.issues);
  const { id: _ignored, ...change } = parsed.data;
  void _ignored;
  const { data, error } = await supabaseAdmin
    .from("announcements")
    .update(change)
    .eq("id", id)
    .select(ANNOUNCEMENT_COLUMNS)
    .maybeSingle();
  if (error) {
    logger.error("[admin/announcements] update error:", error.message);
    return serverError("Could not update the announcement");
  }
  if (!data) return notFound("Announcement not found");
  await audit({
    actor: { ...guard.admin, role: "admin" },
    action: "announcement.update",
    entity: "announcement",
    entityId: id,
    details: change,
  });
  return ok({ announcement: toAnnouncements([data])[0] });
}
