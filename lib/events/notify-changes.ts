/**
 * lib/events/notify-changes.ts  (server only)
 *
 * Tells registered students when the venue or times of their event change.
 *
 * The admin can edit a live event directly: that is announced at once.
 * A club can't; the admin sends the event back first. What students were
 * last told is then kept in events.approved_details, and compared when the
 * event is approved again, so students hear once, when it is final.
 */

import "server-only";
import {
  detailChanges,
  detailsKey,
  keyDetails,
  type KeyDetails,
} from "@/lib/events/change-notice";
import { notifyEventStudents } from "@/lib/notifications";

type EventRow = KeyDetails & {
  id: string;
  name?: string | null;
  status?: string | null;
  approved_details?: KeyDetails | null;
};

/** Columns to save with a status change (empty before the migration). */
export function rememberDetails(before: EventRow, nextStatus: string) {
  if (!("approved_details" in before)) return {};
  if (before.status === "approved" && nextStatus !== "approved")
    return { approved_details: keyDetails(before) };
  if (nextStatus === "approved") return { approved_details: null };
  return {};
}

export async function announceChanges(before: EventRow, after: EventRow) {
  if (after.status !== "approved") return;
  const told =
    before.status === "approved" ? keyDetails(before) : before.approved_details;
  if (!told) return; // first approval: nobody was told anything yet
  const changes = detailChanges(told, after);
  if (!changes.length) return;
  await notifyEventStudents(after.id, {
    kind: "event_change",
    title: `${after.name ?? "Your event"}: details changed`,
    body: changes.join(" "),
    href: `/events/${after.id}`,
    dedupe_key: `change:${after.id}:${detailsKey(keyDetails(after))}`,
  });
}
