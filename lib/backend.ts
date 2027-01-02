/**
 * lib/backend.ts  (server only)
 *
 * How the frontend's server reaches the backend. BACKEND_URL is not a
 * secret; without it the backend on this computer is used.
 */

import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import logger from "@/lib/logger";
import type { ExploreEvent } from "@/types/api";

const BACKEND_URL = (
  process.env.BACKEND_URL || "http://127.0.0.1:4000"
).replace(/\/+$/, "");

/** GET a backend route as the visitor; null when it can't be reached. */
async function ask<T>(path: string): Promise<T | null> {
  try {
    const jar = await cookies();
    const res = await fetch(BACKEND_URL + path, {
      headers: { cookie: jar.toString() },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok ? ((await res.json()) as T) : null;
  } catch (e) {
    logger.error(
      `[backend] ${path} failed. Is the backend running?`,
      e instanceof Error ? e.message : e
    );
    return null;
  }
}

/** Public events, the same for every visitor; kept for five minutes. */
export const getPublicEvents = cache(
  async (): Promise<ExploreEvent[] | null> => {
    try {
      const res = await fetch(`${BACKEND_URL}/api/events/explore`, {
        next: { revalidate: 300 },
        signal: AbortSignal.timeout(10_000),
      });
      return res.ok ? (await res.json()).data.events : null;
    } catch (e) {
      logger.error(
        "[backend] public events:",
        e instanceof Error ? e.message : e
      );
      return null;
    }
  }
);

type SessionUser = { id: string; name?: string; email?: string };

/** The signed-in user, or null. Asked once per page load. */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const jar = await cookies();
  // No login cookie: signed out, no need to ask.
  if (!jar.getAll().some((c) => c.name.includes("next-auth.session-token")))
    return null;
  const session = await ask<{ user?: SessionUser }>("/api/auth/session");
  return session?.user ?? null;
});

/** The signed-in user's role ("user" = student), or null. */
export const getMyRole = cache(async (): Promise<string | null> => {
  const me = await ask<{ data?: { user?: { role?: string } } }>("/api/me");
  return me?.data?.user?.role ?? null;
});
