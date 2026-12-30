/**
 * lib/student/schemas.ts
 *
 * What the student portal's routes accept, and the labels that go with the
 * stored values. Shared by the routes and the forms.
 */

import { z } from "zod";
import { CATEGORIES } from "@/lib/events/lifecycle";

const uuid = z.guid("Must be a valid id");

// ── Interests ──────────────────────────────────────────────────────────────
/** Interests are event categories, so they can be matched to events. */
export const INTERESTS = CATEGORIES.filter((c) => c.value !== "other");
export const interestsSchema = z
  .array(z.string().regex(/^[a-z][a-z0-9_]{1,39}$/, "Unknown interest"))
  .max(12, "Pick up to 12 interests")
  .transform((l) => [...new Set(l)]);

// ── Club applications ──────────────────────────────────────────────────────
export const JOIN_MODES = ["apply", "closed"] as const;
export type JoinMode = (typeof JOIN_MODES)[number];

/**
 * A club's mode from clubs.join_mode. Students only get in by application,
 * so the column's default ("open", from when joining was instant) counts
 * as not recruiting until the club opens applications.
 */
export const joinModeOf = (c: { join_mode?: unknown }): JoinMode =>
  c.join_mode === "apply" ? "apply" : "closed";

export const recruitmentSchema = z.strictObject({
  join_mode: z.enum(JOIN_MODES),
  recruitment_note: z.string().trim().max(1000).nullable().default(null),
  recruitment_closes_at: z.iso
    .datetime({ offset: true })
    .nullable()
    .default(null),
});

/** Are applications open right now? */
export const applicationsOpen = (
  c: { join_mode?: string | null; recruitment_closes_at?: string | null },
  now = Date.now()
) =>
  c.join_mode === "apply" &&
  (!c.recruitment_closes_at || Date.parse(c.recruitment_closes_at) > now);

export const applySchema = z.strictObject({
  message: z
    .string()
    .trim()
    .min(20, "Say a little about yourself (20+ characters)")
    .max(2000),
});

export const APPLICATION_STATUS = {
  submitted: "Submitted",
  under_review: "Under review",
  accepted: "Accepted",
  rejected: "Not accepted",
  withdrawn: "Withdrawn",
} as const;
export type ApplicationStatus = keyof typeof APPLICATION_STATUS;

export const decideApplicationSchema = z.strictObject({
  id: uuid,
  status: z.enum(["under_review", "accepted", "rejected"]),
  note: z.string().trim().max(1000).optional(),
});

// ── Team invitations ───────────────────────────────────────────────────────
export const inviteSchema = z.strictObject({
  /** A college roll number or an account email. */
  who: z.string().trim().min(5, "Enter a roll number or email").max(200),
});

// ── Feedback ───────────────────────────────────────────────────────────────
const stars = z.number().int().min(1, "Pick 1 to 5").max(5);
export const feedbackSchema = z.strictObject({
  overall: stars,
  organization: stars,
  speaker: stars.nullable().default(null),
  venue: stars.nullable().default(null),
  comments: z.string().trim().max(2000).default(""),
  anonymous: z.boolean().default(false),
});
export type FeedbackInput = z.infer<typeof feedbackSchema>;

export const RATINGS = [
  ["overall", "Overall"],
  ["organization", "Organization and management"],
  ["speaker", "Speaker or sessions"],
  ["venue", "Venue and experience"],
] as const;

type Scores = Record<(typeof RATINGS)[number][0], number | null>;

/** Average of each rating (one decimal), ignoring ones left blank. */
export function feedbackAverages(rows: Scores[]) {
  return Object.fromEntries(
    RATINGS.map(([k]) => {
      const v = rows.map((r) => r[k]).filter((n): n is number => n != null);
      return [
        k,
        v.length
          ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10
          : null,
      ];
    })
  ) as Scores;
}

// ── Suggestions ────────────────────────────────────────────────────────────
export const SUGGESTION_KINDS = [
  { value: "hackathon", label: "Hackathon" },
  { value: "workshop", label: "Technical workshop" },
  { value: "guest_lecture", label: "Guest lecture" },
  { value: "competition", label: "Competition" },
  { value: "cultural", label: "Cultural event" },
  { value: "other", label: "Other campus activity" },
] as const;

export const SUGGESTION_STATUS = {
  submitted: "Submitted",
  under_review: "Under review",
  accepted: "Accepted",
  rejected: "Rejected",
} as const;
export type SuggestionStatus = keyof typeof SUGGESTION_STATUS;

export const suggestionSchema = z.strictObject({
  kind: z.enum(SUGGESTION_KINDS.map((k) => k.value) as [string, ...string[]]),
  title: z.string().trim().min(3, "Give it a title").max(160),
  description: z
    .string()
    .trim()
    .min(20, "Describe the idea (20+ characters)")
    .max(4000),
});

export const reviewSuggestionSchema = z
  .strictObject({
    id: uuid,
    status: z.enum(["under_review", "accepted", "rejected"]),
    note: z.string().trim().max(1000).optional(),
  })
  .refine((v) => v.status !== "rejected" || (v.note?.length ?? 0) >= 3, {
    message: "Give the student a reason",
    path: ["note"],
  });

// ── Event options for students (club side) ─────────────────────────────────
export const studentOptionsSchema = z.strictObject({
  allow_cancellation: z.boolean(),
  cancellation_closes_at: z.iso.datetime({ offset: true }).nullable(),
  anonymous_feedback: z.boolean(),
});
