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
  archived: "muted",
};

export const CATEGORIES = [
  { value: "hackathon", label: "Hackathon" },
  { value: "workshop", label: "Workshop" },
  { value: "technical_competition", label: "Technical competition" },
  { value: "seminar", label: "Seminar" },
  { value: "tech_talk", label: "Tech talk" },
  { value: "bootcamp", label: "Bootcamp" },
  { value: "cultural", label: "Cultural" },
  { value: "sports", label: "Sports" },
  { value: "other", label: "Other" },
] as const;
export type Category = (typeof CATEGORIES)[number]["value"];
export const CATEGORY_VALUES = CATEGORIES.map((c) => c.value) as [
  Category,
  ...Category[],
];
export const categoryLabel = (v: string | null | undefined) =>
  CATEGORIES.find((c) => c.value === v)?.label ?? null;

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
