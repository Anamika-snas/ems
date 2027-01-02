/** Budget requests and expenses: shared rules for club and admin routes. */

import { z } from "zod";

export const EXPENSE_CATEGORIES = [
  "venue",
  "equipment",
  "printing",
  "food",
  "prizes",
  "travel",
  "guest",
  "marketing",
  "other",
] as const;

export const EXPENSE_LABEL: Record<
  (typeof EXPENSE_CATEGORIES)[number],
  string
> = {
  venue: "Venue",
  equipment: "Equipment",
  printing: "Printing",
  food: "Food & refreshments",
  prizes: "Prizes",
  travel: "Travel",
  guest: "Guest / speaker",
  marketing: "Marketing",
  other: "Other",
};

export const BUDGET_STATUS_LABEL: Record<string, string> = {
  pending: "Pending",
  approved: "Approved",
  partial: "Partly approved",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
};

const money = z.coerce
  .number()
  .min(0.01, "Amount must be more than 0")
  .max(10_000_000, "Amount is too large")
  .transform((n) => Math.round(n * 100) / 100);

const httpsUrl = z
  .string()
  .trim()
  .url()
  .refine((v) => v.startsWith("https://"), "Use an https:// link");

export const SEMESTER_KEY = z
  .string()
  .regex(/^(odd|even)-\d{4}$/, "Pick a semester");

export const budgetRequestSchema = z.strictObject({
  semester: SEMESTER_KEY,
  event_id: z.uuid().nullable().optional(),
  category: z.enum(EXPENSE_CATEGORIES),
  description: z.string().trim().min(3).max(2000),
  estimate: z
    .array(
      z.strictObject({ item: z.string().trim().min(1).max(120), amount: money })
    )
    .max(30)
    .default([]),
  documents: z
    .array(
      z.strictObject({
        url: httpsUrl,
        name: z.string().trim().max(120).default(""),
      })
    )
    .max(10)
    .default([]),
  amount_requested: money,
});

export const expenseSchema = z.strictObject({
  request_id: z.uuid(),
  description: z.string().trim().min(2).max(300),
  amount: money,
  bill_url: httpsUrl.optional(),
  spent_on: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

export const REQUEST_COLS =
  "id, club_id, event_id, semester, category, description, estimate, documents, amount_requested, amount_approved, status, remarks, history, reviewed_at, created_at, clubs(name), events(name, start_datetime)";

export const EXPENSE_COLS =
  "id, request_id, club_id, description, amount, bill_url, spent_on, status, remarks, created_at";
