/**
 * app/api/me/notifications/route.ts
 *
 * The signed-in student's stored notifications.
 *   GET            → { available, notifications, unread } newest first
 *   GET ?count=1   → { unread } for the bell (no reminders written)
 *   PATCH { ids | all: true, read } → mark read or unread
 *
 * College and club notices come from /api/announcements, which keeps its
 * own read receipts; the page shows both in one list.
 */

import { z } from "zod";
import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireStudent } from "@/lib/auth/require-student";
import { isMissing } from "@/lib/auth/require-staff";
import { writeReminders } from "@/lib/student/reminders";
import { ok, serverError, validationError } from "@/lib/api/response";

async function unreadCount(userId: string) {
  const { count } = await supabaseAdmin
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .is("read_at", null);
  return count ?? 0;
}

export async function GET(req: Request) {
  const guard = await requireStudent();
  if (guard.error) return guard.error;
  const me = guard.student;

  if (new URL(req.url).searchParams.get("count"))
    return ok({ unread: await unreadCount(me.id) });

  await writeReminders(me);
  const { data, error } = await supabaseAdmin
    .from("notifications")
    .select("id, kind, title, body, href, read_at, created_at")
    .eq("user_id", me.id)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) {
    if (isMissing(error.code))
      return ok({ available: false, notifications: [], unread: 0 });
    logger.error("[me/notifications]", error.message);
    return serverError("Could not load notifications");
  }
  return ok({
    available: true,
    notifications: data ?? [],
    unread: await unreadCount(me.id),
  });
}

const patchSchema = z.union([
  z.strictObject({
    ids: z.array(z.guid()).min(1).max(200),
    read: z.boolean(),
  }),
  z.strictObject({ all: z.literal(true), read: z.literal(true) }),
]);

export async function PATCH(req: Request) {
  const guard = await requireStudent();
  if (guard.error) return guard.error;
  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return validationError(parsed.error.issues);
  const b = parsed.data;

  let q = supabaseAdmin
    .from("notifications")
    .update({ read_at: b.read ? new Date().toISOString() : null })
    .eq("user_id", guard.student.id);
  q = "ids" in b ? q.in("id", b.ids) : q.is("read_at", null);
  const { error } = await q;
  if (error) {
    logger.error("[me/notifications] mark:", error.message);
    return serverError("Could not update notifications");
  }
  return ok({ unread: await unreadCount(guard.student.id) });
}
