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
import { passwordMark, verifyPassword } from "@/lib/auth/password";
import {
  loginBlocked,
  loginFailed,
  loginSucceeded,
} from "@/lib/security/login-limit";

export type AuthorizedUser = {
  id: string;
  name: string;
  email: string;
  image: string | null;
  /** Changes with the password; see lib/auth/options.ts. */
  passwordMark: string;
};

export async function authorizeCredentials(
  credentials: Record<string, string> | undefined,
  address = "unknown"
): Promise<AuthorizedUser | null> {
  const email = credentials?.email?.trim().toLowerCase();
  const password = credentials?.password;
  if (!email || !password) return null;
  // Too many wrong passwords lately. Looks the same as a wrong password, so
  // a guesser can't tell when the limit started.
  if (loginBlocked(email, address)) {
    logger.warn("[auth] sign-in paused: too many failed attempts");
    return null;
  }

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
    // Not a wrong password: the sign-in page shows a "try later" message.
    throw new Error("Unavailable");
  }

  // verifyPassword does the same bcrypt work when the user or hash is
  // missing, so unknown emails are not distinguishable by timing.
  const valid = await verifyPassword(password, user?.password_hash);
  if (!user || !valid) {
    loginFailed(email, address);
    return null;
  }
  loginSucceeded(email, address);
  // Blocked by the admin. Checked after the password so a wrong password
  // and a blocked account look the same to someone guessing.
  if (user.is_active === false) return null;

  return {
    id: user.id,
    name: user.full_name || email.split("@")[0] || "User",
    email: user.email,
    image: user.avatar_url ?? null,
    passwordMark: passwordMark(user.password_hash),
  };
}
