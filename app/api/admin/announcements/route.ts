/**
 * app/api/admin/announcements/route.ts
 *
 * GET  → every announcement (college-wide and clubs'), newest first.
 * POST → a college-wide announcement for everyone, students or clubs.
 */

import logger from "@/lib/logger";
import { requireAdmin } from "@/lib/auth/require-admin";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { announcementSchema } from "@/lib/api/schemas";
import { audit } from "@/lib/audit/log";
import { ANNOUNCEMENT_COLUMNS, toAnnouncements } from "@/lib/announcements";
import { created, ok, serverError, validationError } from "@/lib/api/response";

export async function GET() {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;
  const { data, error } = await supabaseAdmin
    .from("announcements")
    .select(ANNOUNCEMENT_COLUMNS)
    .order("created_at", { ascending: false })
    .limit(300);
  if (error) {
    logger.error("[admin/announcements] list error:", error.message);
    return serverError("Could not load announcements");
  }
  return ok({ announcements: toAnnouncements(data) });
}

export async function POST(req: Request) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;
  const parsed = announcementSchema.safeParse(
    (await req.json().catch(() => null)) ?? {}
  );
  if (!parsed.success) return validationError(parsed.error.issues);
  const { data, error } = await supabaseAdmin
    .from("announcements")
    .insert({ ...parsed.data, club_id: null, created_by: guard.admin.id })
    .select(ANNOUNCEMENT_COLUMNS)
    .single();
  if (error) {
    logger.error("[admin/announcements] insert error:", error.message);
    return serverError("Could not post the announcement");
  }
  await audit({
    actor: { ...guard.admin, role: "admin" },
    action: "announcement.create",
    entity: "announcement",
    entityId: (data as { id: string }).id,
    details: { title: parsed.data.title, audience: parsed.data.audience },
  });
  return created({ announcement: toAnnouncements([data])[0] });
}
