/**
 * lib/auth/options.ts
 *
 * How sign-in works: email + password checked against the bcrypt hash in
 * public.users, and a signed session cookie holding the user's stable ID.
 */

import "server-only";
import logger from "@/lib/logger";
import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { createOrUpdateUser } from "@/lib/auth/save-user";
import {
  authorizeCredentials,
  type AuthorizedUser,
} from "@/lib/auth/credentials";
import { passwordMark } from "@/lib/auth/password";
import { addressOf } from "@/lib/security/login-limit";
import { supabaseAdmin } from "@/lib/supabase/admin";

// Fail fast at startup: NEXTAUTH_SECRET must be set explicitly.
// A missing secret means every JWT token could be forged with the
// hardcoded fallback that used to live here — that fallback is gone.
if (!process.env.NEXTAUTH_SECRET) {
  throw new Error(
    "Missing environment variable: NEXTAUTH_SECRET must be set to a strong, " +
      "randomly-generated string (e.g. `openssl rand -base64 32`). " +
      "The application will not start without it."
  );
}

const ACTIVE_CHECK_MS = 60_000;

/**
 * True when the account is blocked, or its password changed after this
 * session began. Lookup errors fail open.
 */
async function isEnded(userId: string, mark: unknown): Promise<boolean> {
  const { data, error } = await supabaseAdmin
    .from("users")
    .select("*")
    .eq("id", userId)
    .maybeSingle();
  if (error) {
    logger.warn("[NextAuth] active check failed; keeping the session");
    return false;
  }
  if (data?.is_active === false) return true;
  // Sessions from before this check carry no mark and run out normally.
  return !!data && !!mark && mark !== passwordMark(data.password_hash);
}

export const authOptions: NextAuthOptions = {
  // process.env.NEXTAUTH_SECRET is guaranteed non-null by the check above.
  secret: process.env.NEXTAUTH_SECRET,

  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: {
          label: "Email",
          type: "email",
          placeholder: "user@example.com",
        },
        password: { label: "Password", type: "password" },
      },
      // Every account must have a password_hash and pass a bcrypt check.
      authorize: (credentials, req) =>
        authorizeCredentials(credentials, addressOf(req?.headers)),
    }),
  ],

  callbacks: {
    async signIn({ user }) {
      // Upsert the user profile into our own users table.
      // We intentionally do NOT log the full user/account objects here
      // as they contain PII (email, name, avatar URL).
      if (user?.id && user?.email) {
        try {
          const result = await createOrUpdateUser({
            id: user.id,
            email: user.email,
            name: user.name ?? user.email.split("@")[0] ?? "User",
            image: user.image,
          });
          if (!result.success) {
            logger.warn(
              `[NextAuth] createOrUpdateUser failed for user ${user.id}: ${result.error}. Continuing sign-in.`
            );
          }
        } catch (err) {
          logger.warn(
            `[NextAuth] createOrUpdateUser threw an unexpected error for user ${user.id}. Continuing sign-in.`,
            err
          );
          // Returning false would block sign-in; log and continue so the
          // user is not silently locked out by a transient DB error.
        }
      }
      return true;
    },

    async jwt({ token, user }) {
      // Attach the user's stable ID to the token on first sign-in only.
      if (user) {
        token.sub = user.id;
        token.passwordMark = (user as AuthorizedUser).passwordMark;
        token.activeCheckedAt = Date.now();
        return token;
      }
      // The admin can block an account, and a new password ends the other
      // sessions. Re-check at most once a minute; throwing here makes
      // NextAuth drop the session cookie, which signs that browser out.
      const checkedAt = Number(token.activeCheckedAt ?? 0);
      if (token.sub && Date.now() - checkedAt > ACTIVE_CHECK_MS) {
        if (await isEnded(token.sub, token.passwordMark)) {
          throw new Error("Account is blocked or the password changed");
        }
        token.activeCheckedAt = Date.now();
      }
      return token;
    },

    async session({ session, token }) {
      // Expose the stable ID on the session object for use in API routes.
      if (session.user) {
        session.user.id = token.sub ?? "";
      }
      // Do NOT log session here — it contains email and other PII.
      return session;
    },
  },

  session: { strategy: "jwt" },

  // NextAuth's debug output prints session tokens, so it stays off.
  debug: false,
};
