/**
 * lib/announcements.ts
 *
 * Announcement shape shared by the admin and club/student routes.
 */

export interface Announcement {
  id: string;
  title: string;
  body: string;
  audience: "all" | "students" | "clubs";
  club_id: string | null;
  club_name: string | null;
  event_id: string | null;
  event_name: string | null;
  is_active: boolean;
  created_at: string;
}

export const ANNOUNCEMENT_COLUMNS =
  "id, title, body, audience, club_id, event_id, is_active, created_at, clubs(name), events(name)";

type Raw = Omit<Announcement, "club_name" | "event_name"> & {
  clubs: { name: string } | { name: string }[] | null;
  events: { name: string } | { name: string }[] | null;
};
const first = <T>(v: T | T[] | null) => (Array.isArray(v) ? v[0] : v);

export function toAnnouncements(rows: unknown): Announcement[] {
  return ((rows as Raw[] | null) ?? []).map(({ clubs, events, ...a }) => ({
    ...a,
    club_name: first(clubs)?.name ?? null,
    event_name: first(events)?.name ?? null,
  }));
}
