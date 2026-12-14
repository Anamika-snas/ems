/**
 * lib/auth/require-club.ts
 *
 * Server-only guard for the club dashboard routes: a signed-in, active
 * club account. The club's id is its user id (clubs.id = users.id).
 */

import { getActor, type Actor } from "@/lib/auth/actor";
import { forbidden, unauthorized } from "@/lib/api/response";

export async function requireClub() {
  const actor = await getActor();
  if (!actor) return { error: unauthorized("Not authenticated") };
  if (actor.role !== "club")
    return { error: forbidden("Only club accounts can do this") };
  return { club: actor as Actor, error: null };
}

/**
 * The club whose records the caller may manage: a club manages its own;
 * the admin manages any club it names (`clubId`).
 */
export async function requireClubManager(clubId?: string | null) {
  const actor = await getActor();
  if (!actor) return { error: unauthorized("Not authenticated") };
  if (actor.role === "club") return { actor, clubId: actor.id, error: null };
  if (actor.role === "admin") {
    if (!clubId) return { error: forbidden("Pick a club first") };
    return { actor, clubId, error: null };
  }
  return { error: forbidden("Only club accounts can do this") };
}
