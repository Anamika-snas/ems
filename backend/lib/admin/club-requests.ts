/** Shared by the club request routes (student/faculty side and admin). */

import { z } from "zod";
import { CLUB_CATEGORIES } from "@/lib/clubs/page-settings";

export const REQUEST_COLUMNS =
  "id, name, category, description, objectives, proposed_faculty, contact_email, requested_by, requested_by_name, status, review_note, reviewed_at, club_id, created_at";

export const clubRequestSchema = z.strictObject({
  name: z.string().trim().min(2, "Club name is too short").max(120),
  category: z.enum(CLUB_CATEGORIES),
  description: z
    .string()
    .trim()
    .min(20, "Say a little more (20+ characters)")
    .max(4000),
  objectives: z.string().trim().max(2000).default(""),
  proposed_faculty: z.string().trim().max(120).default(""),
  contact_email: z.string().trim().toLowerCase().email().optional(),
});
