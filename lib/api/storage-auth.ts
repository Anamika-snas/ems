/**
 * lib/api/storage-auth.ts
 *
 * Shared authorization for storage upload/delete routes. Files live under
 * `<eventId>/…`; the caller must manage that event (its club, the admin, or
 * faculty for IIC events — same rule as the data gateway).
 *
 * Club page photos live under `clubs/<clubId>/…`: only that club (or the
 * admin) may write there.
 */

import { supabaseAdmin } from "@/lib/supabase/admin";
import type { Actor } from "@/lib/auth/actor";
import { managesEvent, type EventFacts } from "@/lib/data/policies";
import { CLUB_PREFIX, ownsClubStoragePath } from "@/lib/api/club-storage-path";

export { CLUB_PREFIX };

export async function authorizeEventStoragePath(
  path: string,
  actor: Actor
): Promise<boolean> {
  if (path.startsWith(CLUB_PREFIX)) return ownsClubStoragePath(path, actor);

  const firstSlash = path.indexOf("/");
  if (firstSlash === -1) return false;
  const eventId = path.substring(0, firstSlash);
  if (!eventId) return false;

  const { data: event, error } = await supabaseAdmin
    .from("events")
    .select("id, club_id, hosted, status")
    .eq("id", eventId)
    .maybeSingle();
  if (error || !event) return false;

  return managesEvent({ actor, events: new Map() }, event as EventFacts);
}
