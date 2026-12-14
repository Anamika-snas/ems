/**
 * lib/events/lifecycle.ts
 *
 * Where an event is in its life:
 *
 *   draft → submitted → under_review → approved → published
 *   → registration_open → registration_closed → ongoing → completed
 *   → results_published → archived          (rejected: sent back to the club)
 *
 * Only draft / pending_approval / under_review / approved / rejected are
 * stored (events.status). The rest follow from publish_at, the registration
 * window, start/end times, results_status and archived_at, so the stage is
 * always right without a background job.
 */

export const STAGES = [
  "draft",
  "submitted",
  "under_review",
  "rejected",
  "approved",
  "published",
  "registration_open",
  "registration_closed",
  "ongoing",
  "completed",
  "results_published",
  "cancelled",
  "archived",
] as const;
export type Stage = (typeof STAGES)[number];

export const STAGE_LABEL: Record<Stage, string> = {
  draft: "Draft",
  submitted: "Submitted",
  under_review: "Under review",
  rejected: "Changes needed",
  approved: "Approved",
  published: "Published",
  registration_open: "Registration open",
  registration_closed: "Registration closed",
  ongoing: "Ongoing",
  completed: "Completed",
  results_published: "Results published",
  cancelled: "Cancelled",
  archived: "Archived",
};

/** Colour family for a stage badge. */
export const STAGE_TONE: Record<
  Stage,
  "muted" | "warn" | "info" | "ok" | "err"
> = {
  draft: "muted",
  submitted: "warn",
  under_review: "warn",
  rejected: "err",
  approved: "info",
  published: "info",
  registration_open: "ok",
  registration_closed: "muted",
  ongoing: "ok",
  completed: "muted",
  results_published: "ok",
  cancelled: "err",
  archived: "muted",
};

/**
 * Default categories. The live list is the event_categories table (the
 * admin adds and hides categories); this copy is the fallback and the
 * source of short badge text.
 */
export const CATEGORIES = [
  { value: "hackathon", label: "Hackathon", badge: "HACKATHON" },
  { value: "technical", label: "Technical Event", badge: "TECHNICAL" },
  { value: "cultural", label: "Cultural Event", badge: "CULTURAL" },
  { value: "workshop", label: "Workshop", badge: "WORKSHOP" },
  { value: "seminar", label: "Seminar", badge: "SEMINAR" },
  { value: "webinar", label: "Webinar", badge: "WEBINAR" },
  { value: "competition", label: "Competition", badge: "COMPETITION" },
  { value: "sports", label: "Sports Event", badge: "SPORTS" },
  { value: "symposium", label: "Symposium", badge: "SYMPOSIUM" },
  { value: "conference", label: "Conference", badge: "CONFERENCE" },
  {
    value: "entrepreneurship",
    label: "Entrepreneurship / Startup Event",
    badge: "STARTUP",
  },
  { value: "other", label: "Other", badge: "OTHER" },
] as const;

/** Values from the first version, still valid on older events. */
const OLD_CATEGORIES: Record<string, string> = {
  technical_competition: "Technical Competition",
  tech_talk: "Tech Talk",
  bootcamp: "Bootcamp",
};

export type CategoryOption = { value: string; label: string };

export const categoryLabel = (v: string | null | undefined) =>
  !v
    ? null
    : (CATEGORIES.find((c) => c.value === v)?.label ??
      OLD_CATEGORIES[v] ??
      v.replace(/_/g, " ").replace(/\b\w/g, (ch) => ch.toUpperCase()));

/** Short upper-case badge text: HACKATHON, CULTURAL… */
export const categoryBadge = (v: string | null | undefined) =>
  !v
    ? null
    : (CATEGORIES.find((c) => c.value === v)?.badge ??
      (categoryLabel(v) ?? v).split(/[\s/]+/)[0].toUpperCase());

/** Registration type: solo, team, or both. */
export type Participation = "individual" | "team" | "both";
export const allowsTeams = (p: string | null | undefined) =>
  p === "team" || p === "both";
export const allowsSolo = (p: string | null | undefined) => p !== "team";

export type LifecycleEvent = {
  status?: string | null;
  publish_at?: string | null;
  start_datetime?: string | null;
  end_datetime?: string | null;
  registration_opens_at?: string | null;
  registration_closes_at?: string | null;
  results_status?: string | null;
  archived_at?: string | null;
};

const t = (iso: string | null | undefined) =>
  iso ? new Date(iso).getTime() : null;

/**
 * Registration window: opens at registration_opens_at, else when the event
 * goes public; closes at registration_closes_at, else when it starts.
 */
export function registrationWindow(e: LifecycleEvent) {
  return {
    opens: t(e.registration_opens_at) ?? t(e.publish_at),
    closes: t(e.registration_closes_at) ?? t(e.start_datetime),
  };
}

export function eventStage(e: LifecycleEvent, now = new Date()): Stage {
  const n = now.getTime();
  if (e.archived_at) return "archived";
  switch (e.status) {
    case "draft":
      return "draft";
    case "pending_approval":
      return "submitted";
    case "under_review":
      return "under_review";
    case "rejected":
      return "rejected";
    case "cancelled":
      return "cancelled";
  }
  if (e.status !== "approved") return "draft";

  const goLive = t(e.publish_at);
  if (goLive !== null && goLive > n) return "approved";
  if (e.results_status === "published") return "results_published";

  const start = t(e.start_datetime);
  const end = t(e.end_datetime) ?? start;
  if (end !== null && end < n) return "completed";
  if (start !== null && start <= n) return "ongoing";

  const { opens, closes } = registrationWindow(e);
  if (opens !== null && n < opens) return "published";
  if (closes !== null && n > closes) return "registration_closed";
  return "registration_open";
}

/** Stages a club may still edit and (re)submit from. */
export const CLUB_EDITABLE: Stage[] = ["draft", "rejected"];

/** Has the event finished (results can be sent)? */
export function hasEnded(e: LifecycleEvent, now = new Date()) {
  const end = t(e.end_datetime) ?? t(e.start_datetime);
  return end !== null && end < now.getTime();
}
