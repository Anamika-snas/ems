/**
 * app/api/club/activity/route.ts
 *
 * The club's own activity posts, scheduled ones included. A club manages
 * its own posts; the admin manages any club's (?clubId=<uuid>).
 *   GET               → posts, newest first, plus the club's events to link
 *   POST   {input}    → create
 *   PATCH  ?id {input}→ edit
 *   DELETE ?id        → delete
 */

import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireClubManager } from "@/lib/auth/require-club";
import { eventIdSchema } from "@/lib/api/schemas";
import {
  badRequest,
  created,
  notFound,
  ok,
  serverError,
  validationError,
} from "@/lib/api/response";
import {
  ACTIVITY_COLUMNS,
  activityInputSchema,
  toActivity,
  type ActivityInput,
} from "@/lib/clubs/activity";

async function guard(req: Request) {
  const url = new URL(req.url);
  const asked = url.searchParams.get("clubId");
  if (asked && !eventIdSchema.safeParse(asked).success)
    return { error: badRequest("Invalid club") };
  return requireClubManager(asked);
}

/** The linked event must be one of this club's. */
async function checkEvent(clubId: string, input: ActivityInput) {
  if (!input.event_id) return null;
  const { data } = await supabaseAdmin
    .from("events")
    .select("id")
    .eq("id", input.event_id)
    .eq("club_id", clubId)
    .maybeSingle();
  return data ? null : badRequest("That event isn't one of this club's");
}

function row(input: ActivityInput) {
  return {
    category: input.category,
    title: input.title,
    body: input.body,
    media: input.media,
    pinned: input.pinned,
    publish_at: input.publish_at ?? new Date().toISOString(),
    event_id: input.event_id,
    updated_at: new Date().toISOString(),
  };
}

export async function GET(req: Request) {
  const g = await guard(req);
  if (g.error) return g.error;

  const [posts, events] = await Promise.all([
    supabaseAdmin
      .from("club_activities")
      .select(ACTIVITY_COLUMNS)
      .eq("club_id", g.clubId)
      .order("publish_at", { ascending: false })
      .limit(300),
    supabaseAdmin
      .from("events")
      .select("id, name, start_datetime, status")
      .eq("club_id", g.clubId)
      .order("start_datetime", { ascending: false }),
  ]);
  if (posts.error) {
    logger.warn("[club/activity]", posts.error.message);
    return ok({ available: false, posts: [], events: events.data ?? [] });
  }
  return ok({
    available: true,
    posts: (posts.data ?? []).map((r) =>
      toActivity(r as Record<string, unknown>)
    ),
    events: events.data ?? [],
  });
}

export async function POST(req: Request) {
  const g = await guard(req);
  if (g.error) return g.error;
  const parsed = activityInputSchema.safeParse(
    await req.json().catch(() => null)
  );
  if (!parsed.success) return validationError(parsed.error.issues);
  const bad = await checkEvent(g.clubId, parsed.data);
  if (bad) return bad;

  const { data: club } = await supabaseAdmin
    .from("clubs")
    .select("name")
    .eq("id", g.clubId)
    .maybeSingle();
  if (!club) return notFound("Club not found");

  const { data, error } = await supabaseAdmin
    .from("club_activities")
    .insert({
      ...row(parsed.data),
      club_id: g.clubId,
      posted_by: g.actor.id,
      posted_by_name: g.actor.role === "admin" ? "College admin" : club.name,
    })
    .select(ACTIVITY_COLUMNS)
    .single();
  if (error) {
    logger.error("[club/activity] insert", error.message);
    return serverError("Could not save the post");
  }
  return created({ post: toActivity(data as Record<string, unknown>) });
}

export async function PATCH(req: Request) {
  const g = await guard(req);
  if (g.error) return g.error;
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!eventIdSchema.safeParse(id).success) return badRequest("Invalid post");
  const parsed = activityInputSchema.safeParse(
    await req.json().catch(() => null)
  );
  if (!parsed.success) return validationError(parsed.error.issues);
  const bad = await checkEvent(g.clubId, parsed.data);
  if (bad) return bad;

  const { data, error } = await supabaseAdmin
    .from("club_activities")
    .update(row(parsed.data))
    .eq("id", id)
    .eq("club_id", g.clubId)
    .select(ACTIVITY_COLUMNS)
    .maybeSingle();
  if (error) {
    logger.error("[club/activity] update", error.message);
    return serverError("Could not save the post");
  }
  if (!data) return notFound("Post not found");
  return ok({ post: toActivity(data as Record<string, unknown>) });
}

export async function DELETE(req: Request) {
  const g = await guard(req);
  if (g.error) return g.error;
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!eventIdSchema.safeParse(id).success) return badRequest("Invalid post");
  const { data, error } = await supabaseAdmin
    .from("club_activities")
    .delete()
    .eq("id", id)
    .eq("club_id", g.clubId)
    .select("id")
    .maybeSingle();
  if (error) return serverError("Could not delete the post");
  if (!data) return notFound("Post not found");
  return ok({ id });
}
