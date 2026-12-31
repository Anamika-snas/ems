"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ErrorState } from "@/components/discover/LoadStates";
import { supabase } from "@/lib/supabase/browserClient";
import { liveFilter } from "@/lib/events/visibility";
import type { ClubInfo } from "@/components/clubs/ClubPageView";
import {
  ClubProfile,
  CLUB_EVENT_FIELDS,
  type ClubEvent,
} from "@/components/clubs/ClubProfile";
import {
  defaultClubPage,
  normalizeClubPage,
  type ClubPageSettings,
} from "@/lib/clubs/page-settings";
import {
  hasSessionState,
  useSessionLoading,
  useSessionState,
} from "@/lib/session-state";

type ClubRow = ClubInfo & { page?: unknown };

const BASE_COLS =
  "id,name,about,avatar_url,faculty_coordinator,faculty_coordinator_designation";

/** Exact name first, then a prefix match so "cie" finds "CIE MLRIT". */
async function findClub(name: string, cols: string) {
  const q = () =>
    supabase.from("clubs").select(cols).eq("is_active", true).limit(1);
  const exact = await q().ilike("name", name);
  if (exact.error || exact.data?.length) return exact;
  return q().ilike("name", `${name}%`);
}

export default function ClubPage() {
  const { clubId } = useParams<{ clubId: string }>();
  const [club, setClub] = useSessionState<ClubInfo | null>(
    `club:${clubId}`,
    null
  );
  const [page, setPage] = useSessionState<ClubPageSettings>(
    `club:${clubId}:page`,
    defaultClubPage
  );
  const [events, setEvents] = useSessionState<ClubEvent[]>(
    `club:${clubId}:events`,
    []
  );
  const [isLoading, setIsLoading] = useSessionLoading(
    `club:${clubId}:loading`,
    true
  );
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const load = async () => {
      setIsLoading(true);
      setFailed(false);
      const name = decodeURIComponent(clubId);
      let res = await findClub(name, `${BASE_COLS},page`);
      // Before the clubs.page migration runs, fall back to the base columns.
      if (res.error) res = await findClub(name, BASE_COLS);

      const matched = res.data?.[0] as unknown as ClubRow | undefined;
      if (!matched) {
        // A failed refresh keeps the page that is already showing.
        if (res.error && hasSessionState(`club:${clubId}`)) return;
        setClub(null);
        setFailed(!!res.error);
        setIsLoading(false);
        return;
      }

      setClub(matched);
      setPage(normalizeClubPage(matched.page));
      // Only events that are public now (approved and past go-live).
      const { data: eventData, error: eventError } = await supabase
        .from("events")
        .select(CLUB_EVENT_FIELDS)
        .eq("club_id", matched.id)
        .eq("status", "approved")
        .or(liveFilter())
        .is("archived_at", null)
        .order("start_datetime", { ascending: true });
      if (eventError && hasSessionState(`club:${clubId}:events`)) return;
      setFailed(!!eventError);
      setEvents(
        ((eventData as unknown as Omit<ClubEvent, "club">[]) || []).map(
          (e) => ({
            ...e,
            club: { name: matched.name },
          })
        )
      );
      setIsLoading(false);
    };
    void load();
  }, [clubId, attempt, setClub, setEvents, setIsLoading, setPage]);

  if (isLoading)
    return (
      <p
        role="status"
        className="py-24 text-center text-ui text-zinc-600 dark:text-zinc-400"
      >
        Loading club…
      </p>
    );
  if (failed)
    return (
      <ErrorState
        className="mx-auto mt-10 max-w-xl"
        title="This club didn't load"
        message="Check your connection and try again."
        onRetry={() => setAttempt((n) => n + 1)}
      />
    );
  if (!club)
    return (
      <div className="dz-panel mx-auto mt-10 flex max-w-md flex-col items-center gap-3 p-8 text-center">
        <p className="font-semibold">Club not found</p>
        <p className="text-ui text-zinc-600 dark:text-zinc-400">
          It may have been renamed or is no longer active.
        </p>
        <Link href="/clubs" className="dz-btn dz-btn--ghost">
          All clubs
        </Link>
      </div>
    );

  return <ClubProfile club={club} page={page} events={events} />;
}
