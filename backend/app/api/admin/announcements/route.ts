/**
 * app/api/admin/announcements/route.ts
 *
 * GET  → every announcement (college-wide and clubs'), newest first, with
 *        how many people have read each.
 * POST → a college-wide announcement: audience (everyone, students, clubs,
 *        faculty, selected clubs, students of selected departments), kind
 *        (general, urgent, deadline, recruitment, policy, reminder), and an
 *        optional publish time and expiry. Needs the operations migration
 *        for anything beyond the old everyone / students / clubs notice.
 */

import logger from "@/lib/logger";
import { requireAdmin } from "@/lib/auth/require-admin";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { readAllIn } from "@/lib/supabase/read-all";
import { adminAnnouncementSchema } from "@/lib/api/schemas";
import { audit } from "@/lib/audit/log";
import { ANNOUNCEMENT_COLUMNS, toAnnouncements } from "@/lib/announcements";
import {
  badRequest,
  created,
  ok,
  serverError,
  validationError,
} from "@/lib/api/response";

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
  const list = toAnnouncements(data);
  if (list.length) {
    const { data: reads } = await readAllIn(
      list.map((a) => a.id),
      (part, from, to) =>
        supabaseAdmin
          .from("announcement_reads")
          .select("announcement_id")
          .in("announcement_id", part)
          .order("announcement_id")
          .order("user_id")
          .range(from, to)
    );
    const n = new Map<string, number>();
    for (const r of reads ?? [])
      n.set(r.announcement_id, (n.get(r.announcement_id) ?? 0) + 1);
    for (const a of list) a.reads = n.get(a.id) ?? 0;
  }
  return ok({ announcements: list });
}

export async function POST(req: Request) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;
  const parsed = adminAnnouncementSchema.safeParse(
    (await req.json().catch(() => null)) ?? {}
  );
  if (!parsed.success) return validationError(parsed.error.issues);
  const { data, error } = await supabaseAdmin
    .from("announcements")
    .insert({
      ...parsed.data,
      publish_at: parsed.data.publish_at ?? null,
      expires_at: parsed.data.expires_at ?? null,
      club_id: null,
      created_by: guard.admin.id,
    })
    .select(ANNOUNCEMENT_COLUMNS)
    .single();
  if (error) {
    if (
      error.code === "42703" ||
      error.code === "PGRST204" ||
      error.code === "23514"
    )
      return badRequest(
        "Run the admin operations migration to use targets, kinds or scheduling"
      );
    logger.error("[admin/announcements] insert error:", error.message);
    return serverError("Could not post the announcement");
  }
  await audit({
    actor: { ...guard.admin, role: "admin" },
    action: "announcement.create",
    entity: "announcement",
    entityId: (data as { id: string }).id,
    details: {
      title: parsed.data.title,
      audience: parsed.data.audience,
      kind: parsed.data.kind,
      targets: parsed.data.targets,
      publish_at: parsed.data.publish_at ?? null,
      expires_at: parsed.data.expires_at ?? null,
    },
  });
  return created({ announcement: toAnnouncements([data])[0] });
}
