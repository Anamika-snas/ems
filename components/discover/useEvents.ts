"use client";

import { liveFilter } from "@/lib/events/visibility";
import { useCallback, useEffect, useState } from "react";
import logger from "@/lib/logger";
import { supabase } from "@/lib/supabase/browserClient";
import { useSessionState } from "@/lib/session-state";
import {
  EVENT_FIELDS,
  toDiscoverEvents,
  type DiscoverEvent,
} from "@/components/discover/types";

export type LoadStatus = "loading" | "error" | "ready";

/**
 * Loads events for the public pages and keeps a failed request apart from an
 * empty result, so the UI can show an error with a working retry instead of
 * "No events yet".
 */
export function useEvents({
  approvedOnly = false,
  ascending = false,
}: { approvedOnly?: boolean; ascending?: boolean } = {}) {
  const key = `events:${approvedOnly}:${ascending}`;
  const [events, setEvents] = useSessionState<DiscoverEvent[]>(key, []);
  const [status, setStatus] = useSessionState<LoadStatus>(
    `${key}:status`,
    "loading"
  );
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setStatus((s) => (s === "ready" ? s : "loading"));
      let query = supabase.from("events").select(EVENT_FIELDS);
      // Public lists: approved and past their go-live time.
      if (approvedOnly) {
        query = query
          .eq("status", "approved")
          .or(liveFilter())
          .is("archived_at", null);
      }
      const { data, error } = await query.order("start_datetime", {
        ascending,
      });
      if (cancelled) return;
      if (error) {
        logger.error("[events] fetch error:", error.message);
        setError(error.message);
        // Keep showing what loaded earlier if a refresh fails.
        setStatus((s) => (s === "ready" ? s : "error"));
        return;
      }
      setEvents(toDiscoverEvents(data));
      setError(null);
      setStatus("ready");
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [approvedOnly, ascending, attempt, setEvents, setStatus]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  return { events, status, error, retry };
}

export type ClubRow = {
  id: string;
  name: string;
  about: string | null;
  avatar_url: string | null;
  /** clubs.page (raw); normalise with normalizeClubPage before use. */
  page?: unknown;
};

/** Same contract as useEvents, for the clubs table. */
export function useClubs() {
  const key = "clubs";
  const [clubs, setClubs] = useSessionState<ClubRow[]>(key, []);
  const [status, setStatus] = useSessionState<LoadStatus>(
    `${key}:status`,
    "loading"
  );
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setStatus((s) => (s === "ready" ? s : "loading"));
      // Clubs the admin removed stay in the table but are hidden.
      const query = (cols: string) =>
        supabase
          .from("clubs")
          .select(cols)
          .eq("is_active", true)
          .order("name", { ascending: true });
      let { data, error } = await query("id,name,about,avatar_url,page");
      // Before the clubs.page migration, read the base columns only.
      if (error) ({ data, error } = await query("id,name,about,avatar_url"));
      if (cancelled) return;
      if (error) {
        logger.error("[clubs] fetch error:", error.message);
        setError(error.message);
        // Keep showing what loaded earlier if a refresh fails.
        setStatus((s) => (s === "ready" ? s : "error"));
        return;
      }
      setClubs((data as unknown as ClubRow[]) ?? []);
      setError(null);
      setStatus("ready");
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [attempt, setClubs, setStatus]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  return { clubs, status, error, retry };
}

/** Turns a raw fetch error into something a student can act on. */
export function friendlyError(message: string | null) {
  if (message && /fetch failed|failed to fetch|network/i.test(message))
    return "We couldn't reach the events server. Check your connection and try again.";
  return "Something went wrong while loading. Please try again.";
}
