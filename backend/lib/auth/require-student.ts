/**
 * lib/auth/require-student.ts  (server only)
 *
 * Guard for the student portal's own routes: signed in, not blocked, and a
 * student account. Every route then uses this id and email, never ones sent
 * by the browser, so students only reach their own records.
 */

import { getActor, type Actor } from "@/lib/auth/actor";
import { forbidden, SIGNED_OUT, unauthorized } from "@/lib/api/response";

export async function requireStudent() {
  const actor = await getActor();
  if (!actor) return { error: unauthorized(SIGNED_OUT) };
  if (actor.role !== "student")
    return { error: forbidden("This is for student accounts") };
  return { student: actor as Actor, error: null };
}
