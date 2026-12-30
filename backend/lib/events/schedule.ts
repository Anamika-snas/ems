/**
 * lib/events/schedule.ts
 *
 * Event schedule (public.event_sessions): types, input schema and the
 * conflict rules shared by the builder, the API and the public page.
 * Times are entered and shown in college time (IST, Asia/Kolkata).
 */

import { z } from "zod";

export const TZ = "Asia/Kolkata";
const IST_OFFSET = "+05:30";

export const SESSION_CATEGORIES = [
  { value: "session", label: "Session" },
  { value: "talk", label: "Talk" },
  { value: "workshop", label: "Workshop" },
  { value: "hands_on", label: "Hands-on" },
  { value: "competition", label: "Competition" },
  { value: "ceremony", label: "Ceremony" },
  { value: "break", label: "Break" },
  { value: "other", label: "Other" },
] as const;
export type SessionCategory = (typeof SESSION_CATEGORIES)[number]["value"];
export const sessionCategoryLabel = (c: string) =>
  SESSION_CATEGORIES.find((x) => x.value === c)?.label ?? "Session";

export const SESSION_LIMITS = {
  title: 160,
  description: 2000,
  venue: 120,
  speaker: 160,
  instructions: 1000,
  sessions: 100,
};

export type Session = {
  id: string;
  title: string;
  description: string;
  starts_at: string;
  ends_at: string;
  venue: string;
  speaker: string;
  category: SessionCategory;
  banner_url: string;
  instructions: string;
  position: number;
};

export const SESSION_COLUMNS =
  "id, title, description, starts_at, ends_at, venue, speaker, category, banner_url, instructions, position";

const text = (max: number) => z.string().trim().max(max).default("");

export const sessionSchema = z.strictObject({
  id: z.uuid(),
  title: z
    .string()
    .trim()
    .min(1, "Every session needs a title")
    .max(SESSION_LIMITS.title),
  description: text(SESSION_LIMITS.description),
  starts_at: z.iso.datetime({ offset: true }),
  ends_at: z.iso.datetime({ offset: true }),
  venue: text(SESSION_LIMITS.venue),
  speaker: text(SESSION_LIMITS.speaker),
  category: z.enum(
    SESSION_CATEGORIES.map((c) => c.value) as [
      SessionCategory,
      ...SessionCategory[],
    ]
  ),
  banner_url: z
    .string()
    .trim()
    .max(1000)
    .refine(
      (u) => u === "" || /^https:\/\/\S+$/i.test(u),
      "Banner must be an https link"
    )
    .default(""),
  instructions: text(SESSION_LIMITS.instructions),
  position: z.number().int().min(0).max(10000).default(0),
});

export const scheduleSchema = z.strictObject({
  sessions: z.array(sessionSchema).max(SESSION_LIMITS.sessions),
});

// ── Time helpers (IST) ──────────────────────────────────────────────────

/** "YYYY-MM-DD" of an instant, in college time. */
export function istDate(iso: string | number | Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

/** "HH:mm" (24h) of an instant, in college time. */
export function istTime(iso: string | number | Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));
}

/** Date "YYYY-MM-DD" + time "HH:mm" in college time → ISO string. */
export function fromIst(date: string, time: string): string {
  return new Date(`${date}T${time}:00${IST_OFFSET}`).toISOString();
}

export const formatTime = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-IN", {
    timeZone: TZ,
    hour: "numeric",
    minute: "2-digit",
  });

export const formatDay = (date: string) =>
  new Date(`${date}T12:00:00${IST_OFFSET}`).toLocaleDateString("en-IN", {
    timeZone: TZ,
    weekday: "long",
    day: "numeric",
    month: "long",
  });

// ── Conflict rules ──────────────────────────────────────────────────────

export type ScheduleIssue = {
  level: "error" | "warning";
  /** Session ids the issue is about (first one is the one to fix). */
  ids: string[];
  message: string;
};

type Span = Pick<
  Session,
  "id" | "title" | "starts_at" | "ends_at" | "venue" | "speaker"
>;

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
const overlaps = (a: Span, b: Span) =>
  Date.parse(a.starts_at) < Date.parse(b.ends_at) &&
  Date.parse(b.starts_at) < Date.parse(a.ends_at);

/** Speakers in one field: "Dr. A, Prof. B & C" → three people. */
export function speakerNames(s: string): string[] {
  return s
    .split(/,|&|\band\b|\//i)
    .map(norm)
    .filter(Boolean);
}

/**
 * Problems with a schedule:
 *   errors   end not after start · outside the event's dates ·
 *            two sessions in the same venue at the same time
 *   warnings one speaker in two sessions at the same time
 * `event` bounds are compared by college-time date, so a session may start
 * before the event's listed start time on its first day (e.g. check-in).
 */
export function scheduleIssues(
  sessions: Span[],
  event: { start_datetime: string | null; end_datetime: string | null }
): ScheduleIssue[] {
  const out: ScheduleIssue[] = [];
  const first = event.start_datetime ? istDate(event.start_datetime) : null;
  const last = event.end_datetime ? istDate(event.end_datetime) : first;

  for (const s of sessions) {
    const a = Date.parse(s.starts_at);
    const b = Date.parse(s.ends_at);
    if (!(b > a)) {
      out.push({
        level: "error",
        ids: [s.id],
        message: `"${s.title || "Untitled"}" must end after it starts.`,
      });
      continue;
    }
    if (first && last) {
      const d1 = istDate(s.starts_at);
      const d2 = istDate(s.ends_at);
      if (d1 < first || d2 > last)
        out.push({
          level: "error",
          ids: [s.id],
          message: `"${s.title || "Untitled"}" is outside the event dates (${formatDay(first)}${
            last !== first ? ` to ${formatDay(last)}` : ""
          }).`,
        });
    }
  }

  const valid = sessions.filter(
    (s) => Date.parse(s.ends_at) > Date.parse(s.starts_at)
  );
  for (let i = 0; i < valid.length; i++) {
    for (let j = i + 1; j < valid.length; j++) {
      const a = valid[i];
      const b = valid[j];
      if (!overlaps(a, b)) continue;
      if (a.venue.trim() && norm(a.venue) === norm(b.venue))
        out.push({
          level: "error",
          ids: [b.id, a.id],
          message: `"${b.title}" and "${a.title}" are both in ${a.venue.trim()} at the same time.`,
        });
      const shared = speakerNames(a.speaker).filter((n) =>
        speakerNames(b.speaker).includes(n)
      );
      if (shared.length)
        out.push({
          level: "warning",
          ids: [b.id, a.id],
          message: `${shared.length === 1 ? "A speaker is" : "Speakers are"} in "${a.title}" and "${b.title}" at the same time.`,
        });
    }
  }
  return out;
}

/** Sessions grouped by college-time day, in time order. */
export function groupByDay<T extends Pick<Session, "starts_at" | "position">>(
  sessions: T[]
): { date: string; sessions: T[] }[] {
  const sorted = [...sessions].sort(
    (a, b) =>
      Date.parse(a.starts_at) - Date.parse(b.starts_at) ||
      a.position - b.position
  );
  const days: { date: string; sessions: T[] }[] = [];
  for (const s of sorted) {
    const d = istDate(s.starts_at);
    const last = days[days.length - 1];
    if (last?.date === d) last.sessions.push(s);
    else days.push({ date: d, sessions: [s] });
  }
  return days;
}

export type SessionState = "upcoming" | "live" | "done";
export function sessionState(
  s: Pick<Session, "starts_at" | "ends_at">,
  now = Date.now()
): SessionState {
  if (now >= Date.parse(s.ends_at)) return "done";
  if (now >= Date.parse(s.starts_at)) return "live";
  return "upcoming";
}
