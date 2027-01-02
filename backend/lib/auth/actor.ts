/**
 * lib/auth/actor.ts
 *
 * Who is calling, read fresh from public.users on every request (never
 * trusted from the client). Null when signed out or blocked; throws (a 500)
 * when the database does not answer.
 */

import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";

export type ActorRole = "admin" | "faculty" | "club" | "student";

export type Actor = {
  id: string;
  email: string;
  role: ActorRole;
};

/** users.role → actor role ("user" and anything unknown are students). */
export function toActorRole(role: string | null | undefined): ActorRole {
  return role === "admin" || role === "faculty" || role === "club"
    ? role
    : "student";
}

export async function getActor(): Promise<Actor | null> {
  const session = await getServerSession(authOptions);
  const email = session?.user?.email;
  if (!email) return null;
  const { data, error } = await supabaseAdmin
    .from("users")
    .select("*")
    .eq("email", email)
    .maybeSingle();
  // Not the same as signed out: the page must not ask for a new sign-in.
  if (error) {
    logger.error("[actor] user lookup:", error.message);
    throw new Error("Could not check who is signed in");
  }
  if (!data || data.is_active === false) return null;
  return {
    id: data.id,
    email: String(data.email).toLowerCase(),
    role: toActorRole(data.role),
  };
}
