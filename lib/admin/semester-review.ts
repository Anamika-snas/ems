/** Semester review: the club's end-of-semester report. Shared rules. */

import { z } from "zod";
import { SEMESTER_KEY } from "@/lib/admin/budget";

export const REVIEW_STATUS_LABEL: Record<string, string> = {
  not_started: "Not started",
  draft: "Draft",
  submitted: "Submitted",
  changes_requested: "Changes requested",
  approved: "Approved",
};

const text = (max: number) => z.string().trim().max(max).default("");

export const reviewDraftSchema = z.strictObject({
  semester: SEMESTER_KEY,
  achievements: text(4000),
  recruitment: text(2000),
  major_activities: text(4000),
  challenges: text(3000),
  next_plans: text(3000),
  budget_notes: text(2000),
  photos: z
    .array(
      z.strictObject({
        url: z
          .string()
          .trim()
          .url()
          .refine((v) => v.startsWith("https://"), "Use https"),
        caption: z.string().trim().max(140).default(""),
      })
    )
    .max(12)
    .default([]),
});

/** Fields a club must fill before it can submit. */
export const REQUIRED: (keyof z.infer<typeof reviewDraftSchema>)[] = [
  "major_activities",
  "achievements",
  "challenges",
  "next_plans",
];

export const REVIEW_COLS =
  "id, club_id, semester, snapshot, achievements, recruitment, major_activities, challenges, next_plans, budget_notes, photos, status, remarks, history, submitted_at, reviewed_at, created_at, updated_at";
