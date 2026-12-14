"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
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
  const [club, setClub] = useState<ClubInfo | null>(null);
  const [page, setPage] = useState<ClubPageSettings>(defaultClubPage);
  const [events, setEvents] = useState<ClubEvent[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setIsLoading(true);
      const name = decodeURIComponent(clubId);
      let res = await findClub(name, `${BASE_COLS},page`);
      // Before the clubs.page migration runs, fall back to the base columns.
      if (res.error) res = await findClub(name, BASE_COLS);

      const matched = res.data?.[0] as unknown as ClubRow | undefined;
      if (!matched) {
        setClub({
          id: name,
          name: name.toUpperCase(),
          about: null,
          avatar_url: null,
        });
        setIsLoading(false);
        return;
      }

      setClub(matched);
      setPage(normalizeClubPage(matched.page));
      // Only events that are public now (approved and past go-live).
      const { data: eventData } = await supabase
        .from("events")
        .select(CLUB_EVENT_FIELDS)
        .eq("club_id", matched.id)
        .eq("status", "approved")
        .or(liveFilter())
        .order("start_datetime", { ascending: true });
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
  }, [clubId]);

  if (isLoading || !club) {
    return (
      <p className="py-24 text-center text-ui text-zinc-400">Loading club…</p>
    );
  }

  return <ClubProfile club={club} page={page} events={events} />;
}
