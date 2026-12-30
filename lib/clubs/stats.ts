/**
 * lib/clubs/stats.ts
 *
 * Real numbers for club pages and the club dashboard, read with the service
 * role and returned as counts only (never member or participant lists).
 *
 * "Live" events follow lib/events/visibility (approved and past their
 * go-live time). Membership comes from public.club_members; until that
 * migration runs the member count is null and the UI shows a dash.
 */

import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { liveFilter } from "@/lib/events/visibility";

export type ClubStats = {
  /** Null when membership isn't set up in the database yet. */
  members: number | null;
  conducted: number;
  ongoing: number;
  upcoming: number;
  /** Confirmed registrations (not waitlisted) across live events. */
  participants: number;
};

export type DirectoryStats = Record<
  string,
  {
    members: number | null;
    upcoming: number;
    /** Start of the club's most recent event that already began, or null. */
    last: string | null;
  }
>;

/** A club counts as active with an upcoming event or one in this window. */
export const ACTIVE_WINDOW_DAYS = 180;

type LiveEvent = {
  id: string;
  club_id: string | null;
  start_datetime: string | null;
  end_datetime: string | null;
};

const PAGE = 1000;

/** Reads every row of a query in pages (PostgREST caps one reply at 1000). */
export async function all<T>(
  page: (
    from: number,
    to: number
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>
): Promise<{ rows: T[]; error: string | null }> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) return { rows, error: error.message };
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return { rows, error: null };
  }
}

export function timing(e: LiveEvent, now = Date.now()) {
  const start = e.start_datetime ? new Date(e.start_datetime).getTime() : null;
  const end = e.end_datetime ? new Date(e.end_datetime).getTime() : start;
  if (start === null) return "upcoming" as const;
  if (end !== null && end < now) return "completed" as const;
  if (start <= now) return "ongoing" as const;
  return "upcoming" as const;
}

async function liveEvents(clubId?: string) {
  return all<LiveEvent>((from, to) => {
    let q = supabaseAdmin
      .from("events")
      .select("id, club_id, start_datetime, end_datetime")
      .eq("status", "approved")
      .or(liveFilter())
      .is("archived_at", null)
      .not("club_id", "is", null);
    if (clubId) q = q.eq("club_id", clubId);
    return q.order("id").range(from, to);
  });
}

/** Members and upcoming events for every club (directory cards). */
export async function directoryStats(): Promise<DirectoryStats> {
  const [events, members] = await Promise.all([
    liveEvents(),
    all<{ club_id: string }>((from, to) =>
      supabaseAdmin
        .from("club_members")
        .select("club_id")
        .eq("status", "active")
        .order("id")
        .range(from, to)
    ),
  ]);
  if (events.error) throw new Error(events.error);

  const out: DirectoryStats = {};
  const row = (id: string) =>
    (out[id] ??= {
      members: members.error ? null : 0,
      upcoming: 0,
      last: null,
    });
  const now = Date.now();
  for (const e of events.rows) {
    if (!e.club_id) continue;
    const r = row(e.club_id);
    if (timing(e, now) === "upcoming") r.upcoming++;
    else if (e.start_datetime && (!r.last || e.start_datetime > r.last))
      r.last = e.start_datetime;
  }
  if (!members.error) {
    for (const m of members.rows) {
      const r = row(m.club_id);
      r.members = (r.members ?? 0) + 1;
    }
  }
  return out;
}

export async function memberCount(clubId: string): Promise<number | null> {
  const { count, error } = await supabaseAdmin
    .from("club_members")
    .select("id", { count: "exact", head: true })
    .eq("club_id", clubId)
    .eq("status", "active");
  // A missing table can come back from a HEAD count as no error and no
  // count, so a null count means "not set up" too.
  return error || count === null ? null : count;
}

/** Header numbers for one club's public page. */
export async function clubStats(clubId: string): Promise<ClubStats> {
  const [events, members] = await Promise.all([
    liveEvents(clubId),
    memberCount(clubId),
  ]);
  if (events.error) throw new Error(events.error);

  const now = Date.now();
  const stats: ClubStats = {
    members,
    conducted: 0,
    ongoing: 0,
    upcoming: 0,
    participants: 0,
  };
  for (const e of events.rows) {
    const t = timing(e, now);
    if (t === "completed") stats.conducted++;
    else if (t === "ongoing") stats.ongoing++;
    else stats.upcoming++;
  }

  const ids = events.rows.map((e) => e.id);
  if (ids.length) {
    const { count, error } = await supabaseAdmin
      .from("event_participants")
      .select("id", { count: "exact", head: true })
      .in("event_id", ids)
      .eq("registration_status", "approved")
      .neq("pass_type", "waitlist");
    if (error) throw new Error(error.message);
    stats.participants = count ?? 0;
  }
  return stats;
}
