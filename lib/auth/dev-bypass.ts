/**
 * lib/auth/dev-bypass.ts
 *
 * Development-only switch: sign in with just an email that exists in the
 * users table, no password check. Handy while building screens.
 *
 * Needs BOTH `NEXT_PUBLIC_DEV_SKIP_PASSWORD=true` and a non-production build,
 * so `next build` / `next start` ignore it even if the variable is left in
 * the environment. Remove the variable (or set it to anything else) to bring
 * password checks back.
 */
export const DEV_SKIP_PASSWORD =
  process.env.NODE_ENV !== "production" &&
  process.env.NEXT_PUBLIC_DEV_SKIP_PASSWORD === "true";
