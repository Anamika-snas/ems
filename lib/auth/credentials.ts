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
import { DEV_ROLES, DEV_SKIP_LOGIN, type DevRole } from "@/lib/auth/dev-bypass";

export type AuthorizedUser = {
  id: string;
  name: string;
  email: string;
  image: string | null;
};

/** users.role → portal ("user" and anything unknown are students). */
const portalOf = (role: unknown) =>
  role === "admin" || role === "club" || role === "faculty" ? role : "student";

/**
 * Dev only (see dev-bypass.ts): the first active account of a role.
 * Filters by role in code, not SQL: users.role can be a Postgres enum that
 * rejects values it doesn't list (e.g. "student").
 */
async function devFirstUser(role: string | undefined) {
  const want: DevRole = DEV_ROLES.find((r) => r === role) ?? "student";
  // Filter by role in SQL so a long student list can't push the only admin
  // past the row limit. users.role may reject values it doesn't list (e.g.
  // "student"), so students are "everything that is not admin/club/faculty".
  const base = supabaseAdmin.from("users").select("*");
  const { data, error } = await (
    want === "student"
      ? base.not("role", "in", "(admin,club,faculty)")
      : base.eq("role", want)
  )
    .order("email", { ascending: true })
    .limit(200);
  if (error) {
    logger.error("[auth] dev skip lookup failed:", error.message);
    return null;
  }
  const user = (data ?? []).find(
    (u) => u.is_active !== false && portalOf(u.role) === want
  );
  if (!user) {
    logger.warn(`[auth] dev skip: no active ${want} account in users table`);
    return null;
  }
  logger.warn(`[auth] DEV_SKIP_LOGIN: signed in as the first ${want} account`);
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
  // Dev skip: only for the explicit dev buttons (devSkip=1). The normal form
  // still checks the password even while the switch is on.
  if (DEV_SKIP_LOGIN && credentials?.devSkip === "1") {
    return devFirstUser(credentials.devRole);
  }
  const email = credentials?.email?.trim().toLowerCase();
  const password = credentials?.password;
  if (!email || !password) return null;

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
  const valid = await verifyPassword(password, user?.password_hash);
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
