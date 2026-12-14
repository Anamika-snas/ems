/**
 * lib/clubs/activity.ts
 *
 * Club activity feed: posts a club writes (public.club_activities) plus
 * entries made from the club's own records (a new event goes live, an
 * event ends, results are out). Shared by the API routes and the pages.
 */

import { z } from "zod";

export const ACTIVITY_CATEGORIES = [
  { value: "announcement", label: "Announcement" },
  { value: "event", label: "Event" },
  { value: "workshop", label: "Workshop" },
  { value: "results", label: "Results" },
  { value: "achievement", label: "Achievement" },
  { value: "recruitment", label: "Recruitment" },
  { value: "photos", label: "Photos" },
  { value: "update", label: "Club update" },
] as const;
export type ActivityCategory = (typeof ACTIVITY_CATEGORIES)[number]["value"];
export const categoryLabel = (c: string) =>
  ACTIVITY_CATEGORIES.find((x) => x.value === c)?.label ?? "Update";

export const ACTIVITY_LIMITS = {
  title: 160,
  body: 4000,
  media: 12,
  caption: 140,
};

export type ActivityMedia = { url: string; caption: string };

/** One feed entry, written or generated. */
export type Activity = {
  id: string;
  club_id: string;
  category: ActivityCategory;
  title: string;
  body: string;
  media: ActivityMedia[];
  pinned: boolean;
  publish_at: string;
  posted_by_name: string | null;
  event: { id: string; name: string; start_datetime: string | null } | null;
  /** Generated from records (not editable), e.g. "Results are out". */
  auto?: boolean;
  /** Club view only: when it was last edited. */
  updated_at?: string;
};

export const ACTIVITY_COLUMNS =
  "id, club_id, event_id, category, title, body, media, pinned, publish_at, posted_by_name, created_at, updated_at, events(id, name, start_datetime)";

const httpsUrl = z
  .string()
  .trim()
  .max(1000)
  .refine((u) => /^https:\/\/\S+$/i.test(u), "Photos must be https links");

export const activityInputSchema = z.strictObject({
  category: z.enum(
    ACTIVITY_CATEGORIES.map((c) => c.value) as [
      ActivityCategory,
      ...ActivityCategory[],
    ]
  ),
  title: z.string().trim().min(1, "Add a title").max(ACTIVITY_LIMITS.title),
  body: z.string().trim().max(ACTIVITY_LIMITS.body).default(""),
  media: z
    .array(
      z.strictObject({
        url: httpsUrl,
        caption: z.string().trim().max(ACTIVITY_LIMITS.caption).default(""),
      })
    )
    .max(ACTIVITY_LIMITS.media)
    .default([]),
  pinned: z.boolean().default(false),
  /** ISO time; omitted = now. Future = scheduled. */
  publish_at: z.iso.datetime({ offset: true }).optional(),
  event_id: z.uuid().nullable().default(null),
});
export type ActivityInput = z.infer<typeof activityInputSchema>;

type One<T> = T | T[] | null | undefined;
const one = <T>(v: One<T>): T | null =>
  Array.isArray(v) ? (v[0] ?? null) : (v ?? null);

/** A club_activities row (with its joined event) → feed entry. */
export function toActivity(r: Record<string, unknown>): Activity {
  const media = Array.isArray(r.media)
    ? (r.media as unknown[])
        .filter(
          (m): m is ActivityMedia =>
            !!m && typeof (m as ActivityMedia).url === "string"
        )
        .map((m) => ({ url: m.url, caption: String(m.caption ?? "") }))
    : [];
  return {
    id: String(r.id),
    club_id: String(r.club_id),
    category: (ACTIVITY_CATEGORIES.some((c) => c.value === r.category)
      ? r.category
      : "update") as ActivityCategory,
    title: String(r.title ?? ""),
    body: String(r.body ?? ""),
    media,
    pinned: !!r.pinned,
    publish_at: String(r.publish_at),
    posted_by_name: (r.posted_by_name as string | null) ?? null,
    event: one(
      r.events as One<{
        id: string;
        name: string;
        start_datetime: string | null;
      }>
    ),
    updated_at: r.updated_at as string | undefined,
  };
}

type FeedEvent = {
  id: string;
  name: string;
  description?: string | null;
  start_datetime: string | null;
  end_datetime: string | null;
  publish_at: string | null;
  created_at?: string | null;
  banners?: Record<string, string> | null;
};

/**
 * Entries made from the club's live events and results:
 *   - "New event" when an event goes public (publish time, else creation)
 *   - "Event wrapped up" once it ends
 *   - "Results are out" when winners were entered
 * Only things that already happened, so nothing is announced early.
 */
export function lifecycleActivities(
  clubId: string,
  events: FeedEvent[],
  resultsAt: Map<string, string>,
  now = Date.now()
): Activity[] {
  const out: Activity[] = [];
  for (const e of events) {
    const ref = { id: e.id, name: e.name, start_datetime: e.start_datetime };
    const banner = e.banners?.["16:9"] || e.banners?.["1x1"] || "";
    const media = banner ? [{ url: banner, caption: "" }] : [];
    const base = {
      club_id: clubId,
      body: "",
      pinned: false,
      posted_by_name: null,
      event: ref,
      auto: true,
    };
    const live = e.publish_at || e.created_at;
    const start = e.start_datetime ? Date.parse(e.start_datetime) : NaN;
    if (live && Date.parse(live) <= now) {
      out.push({
        ...base,
        id: `auto-live-${e.id}`,
        category: "event",
        title: `New event: ${e.name}`,
        body: (e.description ?? "").trim().slice(0, 280),
        media,
        publish_at: live,
      });
    }
    const end = e.end_datetime || e.start_datetime;
    if (end && Date.parse(end) <= now && start <= now) {
      out.push({
        ...base,
        id: `auto-done-${e.id}`,
        category: "event",
        title: `${e.name} wrapped up`,
        media: [],
        publish_at: end,
      });
    }
    const res = resultsAt.get(e.id);
    if (res && Date.parse(res) <= now) {
      out.push({
        ...base,
        id: `auto-results-${e.id}`,
        category: "results",
        title: `Results are out for ${e.name}`,
        media: [],
        publish_at: res,
      });
    }
  }
  return out;
}

/** Pinned first (newest first), then everything else newest first. */
export function sortFeed(items: Activity[]) {
  const t = (a: Activity) => Date.parse(a.publish_at) || 0;
  return {
    pinned: items.filter((a) => a.pinned).sort((a, b) => t(b) - t(a)),
    rest: items.filter((a) => !a.pinned).sort((a, b) => t(b) - t(a)),
  };
}
