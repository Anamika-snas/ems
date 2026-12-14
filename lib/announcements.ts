/**
 * lib/announcements.ts
 *
 * Announcement shape shared by the admin and club/student routes.
 */

export interface Announcement {
  id: string;
  title: string;
  body: string;
  audience: Audience;
  /** general | urgent | deadline | recruitment | policy | reminder */
  kind: AnnouncementKind;
  targets: Targets;
  /** Shown from this time (null = at once). */
  publish_at: string | null;
  /** Hidden after this time (null = never). */
  expires_at: string | null;
  /** Feed only: has the signed-in user opened it? */
  read?: boolean;
  /** Admin list only: how many people opened it. */
  reads?: number;
  club_id: string | null;
  club_name: string | null;
  event_id: string | null;
  event_name: string | null;
  is_active: boolean;
  created_at: string;
}

export const AUDIENCES = [
  "all",
  "students",
  "clubs",
  "faculty",
  "selected_clubs",
  "departments",
] as const;
export type Audience = (typeof AUDIENCES)[number];

export const AUDIENCE_LABEL: Record<Audience, string> = {
  all: "Everyone",
  students: "All students",
  clubs: "All clubs (club leads)",
  faculty: "Faculty coordinators",
  selected_clubs: "Selected clubs",
  departments: "Students of selected departments",
};

export const ANNOUNCEMENT_KINDS = [
  "general",
  "urgent",
  "deadline",
  "recruitment",
  "policy",
  "reminder",
] as const;
export type AnnouncementKind = (typeof ANNOUNCEMENT_KINDS)[number];

export const KIND_LABEL: Record<AnnouncementKind, string> = {
  general: "General",
  urgent: "Urgent",
  deadline: "Submission deadline",
  recruitment: "Recruitment",
  policy: "Policy update",
  reminder: "Semester reminder",
};

export type Targets = { clubs?: string[]; departments?: string[] };

/**
 * "*" so the same query works before and after the operations migration
 * (kind, targets, publish_at, expires_at). Server only.
 */
export const ANNOUNCEMENT_COLUMNS = "*, clubs(name), events(name)";

/** Who is reading, for audience matching. */
export type Reader = {
  id: string;
  role: "admin" | "faculty" | "club" | "student";
  /** Department ids the student belongs to (from the roll number). */
  departments?: string[];
};

/** Is a college-wide notice live right now and meant for this reader? */
export function isForReader(a: Announcement, r: Reader, now = Date.now()) {
  if (!a.is_active) return false;
  if (a.publish_at && Date.parse(a.publish_at) > now) return false;
  if (a.expires_at && Date.parse(a.expires_at) <= now) return false;
  if (r.role === "admin") return true;
  switch (a.audience) {
    case "all":
      return true;
    case "students":
      return r.role === "student";
    case "clubs":
      return r.role === "club";
    case "faculty":
      return r.role === "faculty";
    case "selected_clubs":
      return r.role === "club" && !!a.targets.clubs?.includes(r.id);
    case "departments":
      return (
        r.role === "student" &&
        !!r.departments?.some((d) => a.targets.departments?.includes(d))
      );
  }
  return false;
}

type Raw = Omit<Announcement, "club_name" | "event_name"> & {
  clubs: { name: string } | { name: string }[] | null;
  events: { name: string } | { name: string }[] | null;
};
const first = <T>(v: T | T[] | null) => (Array.isArray(v) ? v[0] : v);

export function toAnnouncements(rows: unknown): Announcement[] {
  return ((rows as Raw[] | null) ?? []).map((row) => {
    const r = row as Raw & Record<string, unknown>;
    return {
      id: r.id,
      title: r.title,
      body: r.body,
      audience: r.audience,
      kind: (r.kind as AnnouncementKind) ?? "general",
      targets: (r.targets as Targets) ?? {},
      publish_at: (r.publish_at as string) ?? null,
      expires_at: (r.expires_at as string) ?? null,
      club_id: r.club_id,
      club_name: first(r.clubs)?.name ?? null,
      event_id: r.event_id,
      event_name: first(r.events)?.name ?? null,
      is_active: r.is_active,
      created_at: r.created_at,
    };
  });
}
