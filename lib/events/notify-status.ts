/**
 * lib/events/notify-status.ts  (server only)
 *
 * Tells students when a club confirms, rejects or moves their registration.
 */

import "server-only";
import { statusOf } from "@/lib/events/live-stats";
import { notifyEmails } from "@/lib/notifications";
import { supabaseAdmin } from "@/lib/supabase/admin";
import logger from "@/lib/logger";

const WORDS = {
  confirmed: ["You're confirmed for", "Your entry pass is ready."],
  waitlist: ["You're on the waitlist for", "We'll tell you if a seat opens."],
  rejected: ["Your registration was not accepted for", ""],
  pending: ["Your registration is pending for", ""],
} as const;

/** `ids` are event_participants rows whose status was just changed. */
export async function notifyRegistrationStatus(ids: string[]) {
  if (!ids.length) return;
  try {
    const { data } = await supabaseAdmin
      .from("event_participants")
      .select(
        "id, email, event_id, registration_status, pass_type, events(name)"
      )
      .in("id", ids);
    await Promise.all(
      (data ?? []).map((r) => {
        const ev = (Array.isArray(r.events) ? r.events[0] : r.events) as {
          name?: string;
        } | null;
        const status = statusOf(r);
        const [lead, body] = WORDS[status];
        return notifyEmails([r.email], {
          kind: "registration",
          title: `${lead} ${ev?.name ?? "the event"}`,
          body,
          href: "/bookings",
          event_id: r.event_id,
          dedupe_key: `reg:${r.id}:${status}`,
        });
      })
    );
  } catch (e) {
    logger.warn("[notifications] registration status:", e);
  }
}
