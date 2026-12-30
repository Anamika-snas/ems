/**
 * lib/auth/dev-bypass.ts
 *
 * Development-only switch: sign in as the first active account of a role with
 * no email or password. Handy while building screens.
 *
 * Needs BOTH `DEV_SKIP_LOGIN=true` (server env, e.g. in .env.local) and a
 * non-production build, so `next build` / `next start` ignore it even if the
 * variable is left in the environment. Remove the variable to bring the
 * normal email and password check back everywhere.
 */
export const DEV_SKIP_LOGIN =
  process.env.NODE_ENV !== "production" &&
  process.env.DEV_SKIP_LOGIN === "true";

/** Roles the dev buttons can sign in as. */
export const DEV_ROLES = ["student", "club", "admin", "faculty"] as const;
export type DevRole = (typeof DEV_ROLES)[number];
