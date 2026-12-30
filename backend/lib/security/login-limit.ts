/**
 * lib/security/login-limit.ts
 *
 * Slows password guessing. Counts wrong passwords per account and address,
 * and per account from anywhere. The load balancer always sends one email's
 * sign-ins to the same process, so these counts are exact.
 *
 * Limits are per account, not per address alone: a whole campus can share
 * one address, and one person's typos must not lock everybody out.
 */

const WINDOW_MS = 15 * 60_000;
const PER_ACCOUNT_AND_ADDRESS = 8;
const PER_ACCOUNT = 50;
const MAX_KEYS = 50_000;

const fails = new Map<string, { count: number; until: number }>();

function count(key: string, now: number) {
  const f = fails.get(key);
  if (!f) return 0;
  if (f.until <= now) {
    fails.delete(key);
    return 0;
  }
  return f.count;
}

function add(key: string, now: number) {
  const n = count(key, now);
  if (!n && fails.size >= MAX_KEYS) {
    // Oldest entry first; keeps memory bounded under attack.
    const oldest = fails.keys().next().value;
    if (oldest !== undefined) fails.delete(oldest);
  }
  const until = n ? fails.get(key)!.until : now + WINDOW_MS;
  fails.set(key, { count: n + 1, until });
}

const pair = (email: string, address: string) => `${email}|${address}`;

export function loginBlocked(
  email: string,
  address: string,
  now = Date.now()
): boolean {
  return (
    count(pair(email, address), now) >= PER_ACCOUNT_AND_ADDRESS ||
    count(email, now) >= PER_ACCOUNT
  );
}

export function loginFailed(email: string, address: string, now = Date.now()) {
  add(pair(email, address), now);
  add(email, now);
}

export function loginSucceeded(email: string, address: string) {
  fails.delete(pair(email, address));
}

/** The caller's address as reported by the proxies in front of us. */
export function addressOf(
  headers: Record<string, unknown> | undefined | null
): string {
  const raw = headers?.["x-forwarded-for"];
  const list = String(Array.isArray(raw) ? raw.join(",") : (raw ?? ""))
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  // The last entry is the one our own proxy added; earlier ones can be faked.
  return list[list.length - 1] ?? "unknown";
}
