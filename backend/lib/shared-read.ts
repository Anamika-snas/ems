/**
 * lib/shared-read.ts  (server only)
 *
 * One database read for everybody who asks the same thing within a few
 * seconds. Only for data that is the same for every visitor (the public
 * event list, seat counts, departments): never for anything personal.
 *
 * The load balancer counts changes and sends that number along
 * (x-ems-version), so after any change the next read is fresh. Without a
 * load balancer (npm run dev, tests) nothing is kept.
 */

import "server-only";
import { headers } from "next/headers";

type Entry = { version: string; until: number; value: Promise<unknown> };
const kept = new Map<string, Entry>();

async function dataVersion() {
  try {
    return (await headers()).get("x-ems-version");
  } catch {
    return null; // not inside a request
  }
}

export async function sharedRead<T>(
  key: string,
  seconds: number,
  read: () => Promise<T>
): Promise<T> {
  const version = await dataVersion();
  if (version === null) return read();
  const now = Date.now();
  const hit = kept.get(key);
  if (hit && hit.version === version && hit.until > now)
    return hit.value as Promise<T>;
  const value = read();
  const entry: Entry = { version, until: now + seconds * 1000, value };
  kept.set(key, entry);
  // A failed read is not kept.
  value.catch(() => kept.get(key) === entry && kept.delete(key));
  return value;
}
