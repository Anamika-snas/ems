/**
 * lib/notifications.ts  (server only)
 *
 * Stored notifications for students. Routes call these helpers after the
 * thing they announce has been saved. They never throw and never block the
 * action: a failed write is only logged. Each row has a dedupe key, so the
 * same thing is stored once per person however often it is sent.
 *
 * College and club notices are NOT copied here: they stay in
 * public.announcements and are merged in by /api/me/notifications.
 */

import "server-only";
import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { isMissing } from "@/lib/auth/require-staff";

export type NotificationKind =
  | "registration"
  | "reminder"
  | "deadline"
  | "event_change"
  | "new_event"
  | "recruitment"
  | "certificate"
  | "team_invite"
  | "checkin"
  | "feedback"
  | "suggestion";

export type Notice = {
  kind: NotificationKind;
  title: string;
  body?: string;
  href?: string;
  event_id?: string | null;
  club_id?: string | null;
  dedupe_key: string;
};

const CHUNK = 500;
const PAGE = 1000;

function chunks<T>(list: T[], size: number) {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

/** Saves one notice for each of these users. */
export async function notifyUsers(userIds: string[], n: Notice) {
  const ids = [...new Set(userIds)];
  if (!ids.length) return;
  try {
    for (const part of chunks(ids, CHUNK)) {
      const { error } = await supabaseAdmin.from("notifications").upsert(
        part.map((user_id) => ({
          user_id,
          kind: n.kind,
          title: n.title.slice(0, 200),
          body: (n.body ?? "").slice(0, 1000),
          href: n.href ?? null,
          event_id: n.event_id ?? null,
          club_id: n.club_id ?? null,
          dedupe_key: n.dedupe_key,
        })),
        { onConflict: "user_id,dedupe_key", ignoreDuplicates: true }
      );
      if (error) {
        if (!isMissing(error.code))
          logger.warn("[notifications] not saved:", error.message);
        return;
      }
    }
  } catch (e) {
    logger.warn("[notifications] not saved:", e);
  }
}

/** Account ids for these emails (people without an account are skipped). */
export async function userIdsByEmail(emails: (string | null | undefined)[]) {
  const list = [
    ...new Set(emails.filter(Boolean).map((e) => e!.trim().toLowerCase())),
  ];
  const ids: string[] = [];
  try {
    for (const part of chunks(list, 200)) {
      const { data } = await supabaseAdmin
        .from("users")
        .select("id")
        .in("email", part);
      ids.push(...(data ?? []).map((u) => u.id as string));
    }
  } catch (e) {
    logger.warn("[notifications] account lookup:", e);
  }
  return ids;
}

export async function notifyEmails(
  emails: (string | null | undefined)[],
  n: Notice
) {
  await notifyUsers(await userIdsByEmail(emails), n);
}

/** Everyone registered for an event, except rejected registrations. */
export async function notifyEventStudents(eventId: string, n: Notice) {
  const emails: string[] = [];
  try {
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supabaseAdmin
        .from("event_participants")
        .select("email")
        .eq("event_id", eventId)
        .neq("registration_status", "rejected")
        .order("id")
        .range(from, from + PAGE - 1);
      if (error) {
        logger.warn("[notifications] participants:", error.message);
        return;
      }
      emails.push(...(data ?? []).map((r) => r.email as string));
      if (!data || data.length < PAGE) break;
    }
  } catch (e) {
    logger.warn("[notifications] participants:", e);
    return;
  }
  await notifyEmails(emails, { ...n, event_id: eventId });
}

/** Followers and active members of a club. */
export async function notifyClubAudience(clubId: string, n: Notice) {
  const ids: string[] = [];
  const read = async (table: "club_follows" | "club_members") => {
    for (let from = 0; ; from += PAGE) {
      let q = supabaseAdmin
        .from(table)
        .select("user_id")
        .eq("club_id", clubId)
        .order("user_id");
      if (table === "club_members") q = q.eq("status", "active");
      const { data, error } = await q.range(from, from + PAGE - 1);
      if (error) return;
      ids.push(...(data ?? []).map((r) => r.user_id as string));
      if (!data || data.length < PAGE) return;
    }
  };
  try {
    await Promise.all([read("club_follows"), read("club_members")]);
  } catch (e) {
    logger.warn("[notifications] club audience:", e);
  }
  await notifyUsers(ids, { ...n, club_id: clubId });
}
