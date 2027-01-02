/**
 * lib/auth/password.ts
 *
 * Password hashing helpers (bcrypt). Server-only. The native build hashes on
 * worker threads, so many people signing in at once don't freeze the server;
 * it reads the hashes bcryptjs made.
 */

import { createHash } from "node:crypto";
import { compare, hash as bcryptHash } from "@node-rs/bcrypt";

export const BCRYPT_ROUNDS = 12;

// Precomputed hash of a random string. Compared against when the account does
// not exist (or has no password) so the response time does not reveal which
// emails are registered.
const DUMMY_HASH =
  "$2b$12$AmfM6xYT3rPkRNp/QYOZJekspv.wMTptnH9TVOOfdP.BdtOH2VFKe";

export function hashPassword(password: string): Promise<string> {
  return bcryptHash(password, BCRYPT_ROUNDS);
}

/**
 * Short mark of the stored hash, kept in the (encrypted) session cookie. When
 * the password changes the mark does too, which ends older sessions.
 */
export const passwordMark = (hash: string | null | undefined) =>
  createHash("sha256")
    .update(hash ?? "")
    .digest("base64url")
    .slice(0, 16);

/**
 * Returns true only when `hash` is a real hash and `password` matches it.
 * A missing hash always returns false, after doing the same amount of work.
 */
export async function verifyPassword(
  password: string,
  hash: string | null | undefined
): Promise<boolean> {
  if (!hash) {
    await compare(password, DUMMY_HASH);
    return false;
  }
  return compare(password, hash);
}
