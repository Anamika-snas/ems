/**
 * lib/events/join-link.ts  (server only)
 *
 * The meeting link of an online event, for people with a confirmed place.
 * Everyone else (guests, waitlist, pending, declined) gets null.
 */

import { statusOf } from "@/lib/events/live-stats";

export function joinLink(
  event: { meeting_link?: unknown; event_mode?: unknown; status?: unknown },
  registration: Parameters<typeof statusOf>[0] | null | undefined
): string | null {
  if (!registration || statusOf(registration) !== "confirmed") return null;
  if (event.status !== "approved" || event.event_mode === "in_person")
    return null;
  const link = String(event.meeting_link ?? "").trim();
  return /^https?:\/\//i.test(link) ? link : null;
}
