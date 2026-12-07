/**
 * app/api/auth/[...nextauth]/route.ts
 *
 * NextAuth.js catch-all API route handler. Configures the authentication provider,
 * JWT callbacks, and session handling. Verifies the email + password against the
 * bcrypt hash in public.users, creates/updates the user in Supabase upon successful
 * sign-in, and embeds the user's stable UUID in the session token.
 */

import logger from "@/lib/logger";
import NextAuth, { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { createOrUpdateUser } from "@/app/actions/auth";
import { authorizeCredentials } from "@/lib/auth/credentials";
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

/** True only when the row says is_active = false. Lookup errors fail open. */
async function isBlocked(userId: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin
    .from("users")
    .select("*")
    .eq("id", userId)
    .maybeSingle();
  if (error) {
    logger.warn("[NextAuth] active check failed; keeping the session");
    return false;
  }
  return data?.is_active === false;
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
      authorize: (credentials) => authorizeCredentials(credentials),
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
        token.activeCheckedAt = Date.now();
        return token;
      }
      // The admin can block an account. Re-check at most once a minute;
      // throwing here makes NextAuth drop the session cookie, which signs
      // the blocked user out.
      const checkedAt = Number(token.activeCheckedAt ?? 0);
      if (token.sub && Date.now() - checkedAt > ACTIVE_CHECK_MS) {
        if (await isBlocked(token.sub)) {
          throw new Error("Account is blocked");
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

  // Only enable NextAuth's verbose debug output in local development.
  debug: process.env.NODE_ENV === "development",
};

const handler = NextAuth(authOptions);
export { handler as GET, handler as POST };
