/**
 * lib/auth/credentials.ts
 *
 * Credentials check used by the NextAuth `authorize()` callback. Every account
 * must have a password_hash; accounts without one cannot sign in until a
 * password is set, either by registering again with the same email (which
 * claims the row) or with scripts/set-password.mjs.
 */

import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { verifyPassword } from "@/lib/auth/password";
import { DEV_SKIP_PASSWORD } from "@/lib/auth/dev-bypass";

export type AuthorizedUser = {
  id: string;
  name: string;
  email: string;
  image: string | null;
};

/**
 * Dev bypass with an empty email: sign in as the first active account of the
 * portal's role (student → "user", club, admin), so Login just works.
 */
/** users.role → portal ("user" and anything unknown are students). */
const portalOf = (role: unknown) =>
  role === "admin" || role === "club" || role === "faculty" ? role : "student";

async function devFirstUser(portal: string | undefined) {
  // Filter by role in code, not SQL: users.role can be a Postgres enum that
  // rejects values it doesn't list (e.g. "student").
  const want = portal === "admin" || portal === "club" ? portal : "student";
  const { data, error } = await supabaseAdmin
    .from("users")
    .select("*")
    .order("email", { ascending: true })
    .limit(500);
  if (error) {
    logger.error("[auth] dev bypass lookup failed:", error.message);
    return null;
  }
  const user = (data ?? []).find(
    (u) => u.is_active !== false && portalOf(u.role) === want
  );
  if (!user) {
    logger.warn(`[auth] dev bypass: no active ${want} account in users table`);
    return null;
  }
  logger.warn("[auth] DEV_SKIP_PASSWORD: signed in as first active account");
  return {
    id: user.id,
    name: user.full_name || String(user.email).split("@")[0] || "User",
    email: user.email,
    image: user.avatar_url ?? null,
  } satisfies AuthorizedUser;
}

export async function authorizeCredentials(
  credentials: Record<string, string> | undefined
): Promise<AuthorizedUser | null> {
  const email = credentials?.email?.trim().toLowerCase();
  const password = credentials?.password;
  // Dev bypass: no email needed (first account of the portal's role), or an
  // email alone (it must still be a real account). Never active in production.
  if (DEV_SKIP_PASSWORD && !email) return devFirstUser(credentials?.devPortal);
  if (!email || (!password && !DEV_SKIP_PASSWORD)) return null;

  const { data: user, error } = await supabaseAdmin
    .from("users")
    // "*" (server only) so this works before and after users.is_active
    // exists; password_hash is never returned from this function.
    .select("*")
    // Look up by email, not the derived id: legacy rows may have a
    // different id, and scripts/set-password.mjs also matches on email.
    .eq("email", email)
    .maybeSingle();

  if (error) {
    logger.error("[auth] DB lookup error during authorize");
    return null;
  }

  // verifyPassword does the same bcrypt work when the user or hash is
  // missing, so unknown emails are not distinguishable by timing.
  if (DEV_SKIP_PASSWORD) {
    logger.warn("[auth] DEV_SKIP_PASSWORD is on: password check skipped");
  }
  const valid = DEV_SKIP_PASSWORD
    ? true
    : await verifyPassword(password!, user?.password_hash);
  if (!user || !valid) return null;
  // Blocked by the admin. Checked after the password so a wrong password
  // and a blocked account look the same to someone guessing.
  if (user.is_active === false) return null;

  return {
    id: user.id,
    name: user.full_name || email.split("@")[0] || "User",
    email: user.email,
    image: user.avatar_url ?? null,
  };
}
