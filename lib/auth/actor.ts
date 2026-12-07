/**
 * lib/auth/actor.ts
 *
 * Who is calling, read fresh from public.users on every request (never
 * trusted from the client). Null when signed out or blocked.
 */

import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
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
  if (error || !data || data.is_active === false) return null;
  return {
    id: data.id,
    email: String(data.email).toLowerCase(),
    role: toActorRole(data.role),
  };
}
