/**
 * lib/api/club-storage-path.ts
 *
 * Club page photos live under `clubs/<clubId>/…` in storage. Kept apart from
 * storage-auth.ts (which needs the server-only admin client) so it is easy
 * to test.
 */

import type { Actor } from "@/lib/auth/actor";

export const CLUB_PREFIX = "clubs/";

/** `clubs/<clubId>/<file>`: the club itself or the admin. */
export function ownsClubStoragePath(path: string, actor: Actor): boolean {
  const [, clubId, ...rest] = path.split("/");
  if (!clubId || rest.length === 0 || rest.some((s) => !s)) return false;
  return (
    actor.role === "admin" || (actor.role === "club" && actor.id === clubId)
  );
}
