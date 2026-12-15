/**
 * lib/student/reminders.ts  (server only)
 *
 * Reminders are written when the student opens the app (there is no
 * background job): events they registered for that start within two days,
 * registration closing within two days for events of clubs they follow or
 * joined, and feedback still to give for events they attended. Dedupe keys
 * keep each reminder to one row; a moved start time gives a new one.
 */

import "server-only";
import type { Actor } from "@/lib/auth/actor";
import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { liveFilter } from "@/lib/events/visibility";
import { eventStage } from "@/lib/events/lifecycle";
import { notifyUsers } from "@/lib/notifications";
import { mineFilter } from "@/lib/student/records";

const DAY = 86_400_000;

const at = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });

/** Clubs the student follows or is an active member of. */
export async function myClubIds(userId: string) {
  const [f, m] = await Promise.all([
    supabaseAdmin.from("club_follows").select("club_id").eq("user_id", userId),
    supabaseAdmin
      .from("club_members")
      .select("club_id")
      .eq("user_id", userId)
      .eq("status", "active"),
  ]);
  return [
    ...new Set(
      [...(f.data ?? []), ...(m.data ?? [])].map((r) => r.club_id as string)
    ),
  ];
}

export async function writeReminders(student: Actor, now = Date.now()) {
  try {
    const [{ data: regs }, { data: att }, clubIds] = await Promise.all([
      supabaseAdmin
        .from("event_participants")
        .select("event_id, registration_status")
        .eq("email", student.email),
      supabaseAdmin
        .from("event_attendance")
        .select("event_id")
        .or(mineFilter(student.email)),
      myClubIds(student.id),
    ]);
    const registered = new Set((regs ?? []).map((r) => r.event_id as string));
    const going = (regs ?? [])
      .filter((r) => r.registration_status !== "rejected")
      .map((r) => r.event_id as string);
    const attended = [...new Set((att ?? []).map((r) => r.event_id as string))];
    const none = Promise.resolve({ data: [] as Record<string, unknown>[] });

    const [soon, closing, ended, given] = await Promise.all([
      going.length
        ? supabaseAdmin
            .from("events")
            .select("id, name, venue, start_datetime")
            .in("id", going)
            .eq("status", "approved")
            .gt("start_datetime", new Date(now).toISOString())
            .lte("start_datetime", new Date(now + 2 * DAY).toISOString())
        : none,
      clubIds.length
        ? supabaseAdmin
            .from("events")
            .select("*")
            .eq("status", "approved")
            .or(liveFilter(new Date(now)))
            .in("club_id", clubIds)
            .gt("start_datetime", new Date(now).toISOString())
        : none,
      attended.length
        ? supabaseAdmin
            .from("events")
            .select("id, name, end_datetime")
            .in("id", attended)
            .lt("end_datetime", new Date(now).toISOString())
            .gt("end_datetime", new Date(now - 30 * DAY).toISOString())
        : none,
      attended.length
        ? supabaseAdmin
            .from("event_feedback")
            .select("event_id")
            .eq("user_id", student.id)
        : none,
    ]);

    const jobs: Promise<void>[] = [];
    for (const e of (soon.data ?? []) as Record<string, string>[])
      jobs.push(
        notifyUsers([student.id], {
          kind: "reminder",
          title: `${e.name} is coming up`,
          body: `Starts ${at(e.start_datetime)}${e.venue ? ` at ${e.venue}` : ""}. Keep your entry pass ready.`,
          href: `/events/${e.id}`,
          event_id: e.id,
          dedupe_key: `start:${e.id}:${Date.parse(e.start_datetime)}`,
        })
      );
    for (const e of (closing.data ?? []) as Record<string, string>[]) {
      const closes = e.registration_closes_at ?? e.start_datetime;
      if (
        registered.has(e.id) ||
        eventStage(e, new Date(now)) !== "registration_open" ||
        Date.parse(closes) > now + 2 * DAY
      )
        continue;
      jobs.push(
        notifyUsers([student.id], {
          kind: "deadline",
          title: `Registration closes soon for ${e.name}`,
          body: `Register before ${at(closes)}.`,
          href: `/events/${e.id}`,
          event_id: e.id,
          dedupe_key: `closes:${e.id}:${Date.parse(closes)}`,
        })
      );
    }
    const done = new Set((given.data ?? []).map((g) => g.event_id as string));
    for (const e of (ended.data ?? []) as Record<string, string>[])
      if (!done.has(e.id))
        jobs.push(
          notifyUsers([student.id], {
            kind: "feedback",
            title: `How was ${e.name}?`,
            body: "Tell the organizers what worked. It takes a minute.",
            href: `/events/${e.id}#feedback`,
            event_id: e.id,
            dedupe_key: `feedback:${e.id}`,
          })
        );
    await Promise.all(jobs);
  } catch (e) {
    logger.warn("[reminders]", e);
  }
}
