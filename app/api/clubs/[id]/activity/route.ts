/**
 * app/api/clubs/[id]/activity/route.ts
 *
 * GET → the club's public activity feed: its published posts (publish time
 *       reached) plus entries made from its live events and published
 *       results. Only this club's records. Newest first, pinned apart.
 *       ?category=<value> narrows it.
 */

import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { eventIdSchema } from "@/lib/api/schemas";
import { badRequest, notFound, ok } from "@/lib/api/response";
import { liveFilter } from "@/lib/events/visibility";
import {
  ACTIVITY_CATEGORIES,
  ACTIVITY_COLUMNS,
  lifecycleActivities,
  sortFeed,
  toActivity,
  type Activity,
} from "@/lib/clubs/activity";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: RouteContext) {
  const { id } = await params;
  if (!eventIdSchema.safeParse(id).success) return badRequest("Invalid club");
  const category = new URL(req.url).searchParams.get("category");
  if (category && !ACTIVITY_CATEGORIES.some((c) => c.value === category))
    return badRequest("Unknown category");

  const { data: club } = await supabaseAdmin
    .from("clubs")
    .select("id")
    .eq("id", id)
    .eq("is_active", true)
    .maybeSingle();
  if (!club) return notFound("Club not found");

  const now = new Date();
  const [posts, events] = await Promise.all([
    supabaseAdmin
      .from("club_activities")
      .select(ACTIVITY_COLUMNS)
      .eq("club_id", id)
      .lte("publish_at", now.toISOString())
      .order("publish_at", { ascending: false })
      .limit(100),
    supabaseAdmin
      .from("events")
      .select(
        "id, name, description, start_datetime, end_datetime, publish_at, created_at, banners, results_status"
      )
      .eq("club_id", id)
      .eq("status", "approved")
      .or(liveFilter(now))
      .is("archived_at", null),
  ]);

  // Posts table missing (migration not applied): still show generated ones.
  const available = !posts.error;
  if (posts.error) logger.warn("[clubs/activity]", posts.error.message);
  if (events.error)
    logger.error("[clubs/activity] events", events.error.message);

  const evs = events.data ?? [];
  const resultsAt = new Map<string, string>();
  const withResults = evs
    .filter((e) => e.results_status === "published")
    .map((e) => e.id);
  if (withResults.length) {
    const { data: wins } = await supabaseAdmin
      .from("event_winners")
      .select("event_id, created_at")
      .in("event_id", withResults);
    for (const w of wins ?? []) {
      const at = resultsAt.get(w.event_id);
      if (!at || w.created_at > at) resultsAt.set(w.event_id, w.created_at);
    }
  }

  let items: Activity[] = [
    ...(posts.data ?? []).map((r) => toActivity(r as Record<string, unknown>)),
    ...lifecycleActivities(id, evs, resultsAt, now.getTime()),
  ];
  // A post the club linked to an event that is no longer public keeps its
  // text but not the link.
  const liveIds = new Set(evs.map((e) => e.id));
  items = items.map((a) =>
    a.event && !liveIds.has(a.event.id) ? { ...a, event: null } : a
  );
  if (category) items = items.filter((a) => a.category === category);

  return ok({ available, ...sortFeed(items) });
}
