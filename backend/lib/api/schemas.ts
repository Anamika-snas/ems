/**
 * lib/api/schemas.ts
 *
 * Zod validation schemas for every API route under app/api/.
 * Each schema describes only the fields that the route reads from the request;
 * server-generated values (IDs, timestamps, status) are NOT validated here.
 *
 * Validation is intentionally strict:
 *   - no .passthrough() — extra fields are stripped
 *   - string fields are .trim()'d at the schema level
 *   - enums are exhaustive
 */

import { z } from "zod";
import { isRealDate } from "@/lib/utils/real-date";
import { normalizeRoll, parseRoll } from "@/lib/college/roll";

// ---------------------------------------------------------------------------
// Shared primitives
// ---------------------------------------------------------------------------

/** Non-empty trimmed string. */
const nonEmptyString = (label: string) =>
  z.string().trim().min(1, `${label} is required`);

/** UUID-shaped ID from the client. z.guid() keeps zod 3's loose format
 *  check; z.uuid() would also reject non-RFC version/variant digits. */
const uuid = z.guid("Must be a valid UUID");

/** ISO-8601 datetime string that can be parsed by Date. */
const isoDatetime = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required`)
    .refine(isRealDate, {
      message: `${label} must be a valid ISO-8601 datetime`,
    });

/**
 * A new password. bcrypt reads only the first 72 bytes, so a longer one is
 * refused instead of being cut without a word.
 */
const newPassword = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .refine((p) => new TextEncoder().encode(p).length <= 72, {
    message: "Password is too long (72 characters at most)",
  });

/** Positive integer — used for participant counts, budgets, etc. */
const positiveInt = (label: string) =>
  z.coerce
    .number({ error: `${label} must be a number` })
    .int(`${label} must be a whole number`)
    .positive(`${label} must be greater than 0`);

/** Non-negative number — allows 0 (e.g. estimated_budget). */
const nonNegativeNumber = (label: string) =>
  z.coerce
    .number({ error: `${label} must be a number` })
    .min(0, `${label} must be 0 or greater`);

// ---------------------------------------------------------------------------
// Allowed storage bucket names (mirrors the allowlists in the route files)
// ---------------------------------------------------------------------------
export const ALLOWED_STORAGE_BUCKETS = [
  "permission-letters",
  "event-reports",
  "profile-avatars",
  "event-assets",
  "event-images",
] as const;

export type AllowedBucket = (typeof ALLOWED_STORAGE_BUCKETS)[number];

// ---------------------------------------------------------------------------
// POST /api/auth/register  (JSON body)
// ---------------------------------------------------------------------------

export const registerSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Invalid email address")
    .min(1, "Email is required"),
  password: newPassword,
  full_name: z.string().trim().min(1, "Full name is required").max(100),
});

export type RegisterInput = z.infer<typeof registerSchema>;

// ---------------------------------------------------------------------------
// POST /api/events/create  (multipart/form-data — fields only, not the file)
// ---------------------------------------------------------------------------

/**
 * Validates the text fields extracted from the FormData.
 * The actual File object is validated separately in the route (MIME type,
 * size) because Zod cannot operate on a Blob/File instance.
 */
export const createEventSchema = z
  .object({
    name: nonEmptyString("Event name"),
    theme: nonEmptyString("Event theme"),
    start_datetime: isoDatetime("Start datetime"),
    end_datetime: isoDatetime("End datetime"),
    estimated_participants: positiveInt("Estimated participants"),
    estimated_budget: nonNegativeNumber("Estimated budget"),
    club_id: uuid.describe("Club ID"),
    event_type: z.enum(["free", "paid"], {
      error: 'Event type must be "free" or "paid"',
    }),
  })
  .refine((d) => new Date(d.end_datetime) >= new Date(d.start_datetime), {
    message: "End datetime must be after start datetime",
    path: ["end_datetime"],
  });

export type CreateEventInput = z.infer<typeof createEventSchema>;

// ---------------------------------------------------------------------------
// POST /api/storage/upload  (multipart/form-data — text fields only)
// ---------------------------------------------------------------------------

export const storageUploadSchema = z.object({
  bucket: z.enum(ALLOWED_STORAGE_BUCKETS, {
    error: `Bucket must be one of: ${ALLOWED_STORAGE_BUCKETS.join(", ")}`,
  }),
  /**
   * Storage path for the file. Authorization is handled separately in the
   * route — this schema only checks for structural validity (no '..' segments).
   */
  path: z
    .string()
    .trim()
    .min(1, "Path is required")
    .refine((p) => !p.includes(".."), {
      message: "Path must not contain '..' directory traversal",
    }),
});

export type StorageUploadInput = z.infer<typeof storageUploadSchema>;

// ---------------------------------------------------------------------------
// POST /api/storage/delete  (JSON body)
// ---------------------------------------------------------------------------

export const storageDeleteSchema = z.object({
  bucket: z.enum(ALLOWED_STORAGE_BUCKETS, {
    error: `Bucket must be one of: ${ALLOWED_STORAGE_BUCKETS.join(", ")}`,
  }),
  path: z
    .string()
    .trim()
    .min(1, "Path is required")
    .refine((p) => !p.includes(".."), {
      message: "Path must not contain '..' directory traversal",
    }),
});

export type StorageDeleteInput = z.infer<typeof storageDeleteSchema>;

// ---------------------------------------------------------------------------
// PATCH /api/me  (JSON body — all fields optional)
// ---------------------------------------------------------------------------

// Strict: extra fields are rejected — never write unexpected columns to users.
export const patchMeSchema = z.strictObject(
  {
    first_name: z
      .string()
      .trim()
      .max(100, "First name too long")
      .nullable()
      .optional(),
    last_name: z
      .string()
      .trim()
      .max(100, "Last name too long")
      .nullable()
      .optional(),
    phone_number: z
      .string()
      .trim()
      .max(20, "Phone number too long")
      .regex(/^[+\d\s\-().]*$/, "Phone number contains invalid characters")
      .refine((p) => p === "" || p.replace(/\D/g, "").length >= 10, {
        message: "Enter a full phone number (at least 10 digits)",
      })
      .nullable()
      .optional(),
    /** Class section (A, B, C…). Roll, branch and year come from the email. */
    section: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9]{0,5}$/, "Section is letters or digits, up to 5")
      .nullable()
      .optional(),
  },
  "Unexpected fields in request body"
);

export type PatchMeInput = z.infer<typeof patchMeSchema>;

// ---------------------------------------------------------------------------
// Admin (super admin) routes under /api/admin/*
// ---------------------------------------------------------------------------

const adminEventFields = {
  name: z.string().trim().min(2, "Event name is too short").max(200),
  description: z.string().trim().max(5000).nullable(),
  theme: z.string().trim().max(120).nullable(),
  venue: z.string().trim().max(200).nullable(),
  start_datetime: isoDatetime("Start"),
  end_datetime: isoDatetime("End"),
  /** null = hosted by the institution, no club. */
  club_id: uuid.nullable(),
  event_type: z.enum(["free", "paid"]),
  estimated_participants: z.number().int().min(0).max(100000).nullable(),
  /** Go-live time on the public site; null = as soon as approved. */
  publish_at: isoDatetime("Go-live time").nullable(),
};

const endAfterStart = (v: { start_datetime?: string; end_datetime?: string }) =>
  !v.start_datetime ||
  !v.end_datetime ||
  new Date(v.end_datetime) >= new Date(v.start_datetime);

/**
 * POST /api/admin/events — the admin adds an event. It goes live at once
 * (status "approved") unless the admin saves it as pending.
 */
export const adminCreateEventSchema = z
  .strictObject({
    ...adminEventFields,
    description: adminEventFields.description.optional(),
    theme: adminEventFields.theme.optional(),
    venue: adminEventFields.venue.optional(),
    club_id: adminEventFields.club_id.optional(),
    event_type: adminEventFields.event_type.default("free"),
    estimated_participants: adminEventFields.estimated_participants.optional(),
    publish_at: adminEventFields.publish_at.optional(),
    status: z.enum(["approved", "pending_approval"]).default("approved"),
  })
  .refine(endAfterStart, {
    message: "End must be after start",
    path: ["end_datetime"],
  });

export type AdminCreateEventInput = z.infer<typeof adminCreateEventSchema>;

/**
 * PATCH /api/admin/events/[id] — change status (approve, hide, reopen)
 * and/or edit any detail of any event.
 */
export const adminUpdateEventSchema = z
  .strictObject({
    status: z.enum(["approved", "rejected", "pending_approval"]).optional(),
    name: adminEventFields.name.optional(),
    description: adminEventFields.description.optional(),
    theme: adminEventFields.theme.optional(),
    venue: adminEventFields.venue.optional(),
    start_datetime: adminEventFields.start_datetime.optional(),
    end_datetime: adminEventFields.end_datetime.optional(),
    club_id: adminEventFields.club_id.optional(),
    event_type: adminEventFields.event_type.optional(),
    estimated_participants: adminEventFields.estimated_participants.optional(),
    publish_at: adminEventFields.publish_at.optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: "Nothing to change" })
  .refine(endAfterStart, {
    message: "End must be after start",
    path: ["end_datetime"],
  });

export type AdminUpdateEventInput = z.infer<typeof adminUpdateEventSchema>;

/**
 * POST /api/admin/clubs — the admin creates a club and its login.
 * If the email already has an account, that account becomes the club's
 * owner; the password is then optional and only replaces the old one when
 * given.
 */
export const adminCreateClubSchema = z.strictObject({
  name: z.string().trim().min(2, "Club name is too short").max(80),
  email: z.string().trim().toLowerCase().email("Invalid email address"),
  password: newPassword.optional(),
  about: z.string().trim().max(500).optional(),
});

export type AdminCreateClubInput = z.infer<typeof adminCreateClubSchema>;

/** PATCH /api/admin/clubs/[id] — soft remove (false) or restore (true). */
export const adminClubActiveSchema = z.strictObject({
  is_active: z.boolean(),
});

/** PATCH /api/admin/users/[id] — block/unblock and/or change role. */
export const adminUpdateUserSchema = z
  .strictObject({
    is_active: z.boolean().optional(),
    role: z.enum(["user", "club", "admin", "faculty"]).optional(),
  })
  .refine((v) => v.is_active !== undefined || v.role !== undefined, {
    message: "Nothing to change",
  });

export type AdminUpdateUserInput = z.infer<typeof adminUpdateUserSchema>;

// ---------------------------------------------------------------------------
// PATCH /api/me/password  (JSON body)
// ---------------------------------------------------------------------------

export const changePasswordSchema = z
  .object({
    current_password: z.string().min(1, "Current password is required"),
    new_password: newPassword,
  })
  .refine((v) => v.new_password !== v.current_password, {
    message: "New password must be different from the current one",
    path: ["new_password"],
  });

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

// ---------------------------------------------------------------------------
// POST /api/events/[id]/registration  (JSON body)
// ---------------------------------------------------------------------------

/** What a student confirms or fills in on the registration form. */
export const studentDetailsSchema = z.strictObject({
  name: z.string().trim().min(2, "Enter your full name").max(100).optional(),
  section: z
    .string()
    .trim()
    .max(5)
    .regex(/^[A-Za-z0-9]*$/, "Section is a letter or number, like A")
    .optional(),
  phone: z
    .string()
    .trim()
    .regex(/^[6-9]\d{9}$/, "Enter a 10-digit mobile number")
    .optional(),
});

export const eventRegistrationSchema = z.object({
  /** Required when the event sells tickets; ignored otherwise. */
  ticket_id: uuid.optional(),
  details: studentDetailsSchema.optional(),
});

export type EventRegistrationInput = z.infer<typeof eventRegistrationSchema>;

/** Event ID from the route path. */
export const eventIdSchema = uuid;

// ---------------------------------------------------------------------------
// Event results (winners) and attendance — club owner or admin
// ---------------------------------------------------------------------------

/** College roll number (24R21A0501); blank → null. */
const rollNo = z
  .string()
  .trim()
  .transform((s) => normalizeRoll(s))
  .refine((s) => s === "" || parseRoll(s) !== null, {
    message: "Roll number must look like 24R21A0501",
  })
  .transform((s) => (s === "" ? null : s))
  .nullable()
  .optional();

/** Branch / year / section a club enters (branch and year can also come
 *  from the roll number on the server). */
const studentFields = {
  branch: z
    .string()
    .trim()
    .max(40)
    .transform((s) => (s === "" ? null : s))
    .nullable()
    .optional(),
  year_of_study: z.number().int().min(1).max(4).nullable().optional(),
  section: z
    .string()
    .trim()
    .max(10)
    .transform((s) => (s === "" ? null : s.toUpperCase()))
    .nullable()
    .optional(),
};

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((s) => (s === "" ? null : s))
    .nullable()
    .optional();

export const winnerSchema = z.strictObject({
  position: z.number().int().min(1).max(50),
  prize: optionalText(80),
  name: z.string().trim().min(1, "Name is required").max(120),
  roll_no: rollNo,
  team_name: optionalText(120),
  ...studentFields,
});

/** PUT /api/events/[id]/winners — replaces the whole winners list. */
export const putWinnersSchema = z.strictObject({
  winners: z.array(winnerSchema).max(100, "At most 100 winners"),
});

export type WinnerInput = z.infer<typeof winnerSchema>;

export const attendeeSchema = z.strictObject({
  name: z.string().trim().min(1, "Name is required").max(120),
  roll_no: rollNo,
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Invalid email")
    .nullable()
    .optional(),
  participant_id: uuid.nullable().optional(),
  ...studentFields,
});

/** POST /api/events/[id]/attendance — add one or many attendees. */
export const postAttendanceSchema = z.strictObject({
  attendees: z
    .array(attendeeSchema)
    .min(1, "Add at least one person")
    .max(2000, "At most 2000 at a time"),
});

export type AttendeeInput = z.infer<typeof attendeeSchema>;

/** PUT /api/events/[id]/attendance — replace the whole list (may be empty). */
export const putAttendanceSchema = z.strictObject({
  attendees: z.array(attendeeSchema).max(5000, "At most 5000 people"),
});

// ---------------------------------------------------------------------------
// Event lifecycle (admin review) and departments
// ---------------------------------------------------------------------------

export const REVIEW_ACTIONS = [
  "start",
  "approve",
  "reject",
  "request_changes",
  "cancel",
  "comment",
  "publish_results",
  "hide_results",
  "archive",
  "unarchive",
] as const;

/** POST /api/admin/events/[id]/review */
export const eventReviewSchema = z
  .strictObject({
    action: z.enum(REVIEW_ACTIONS),
    feedback: z
      .string()
      .trim()
      .max(2000)
      .optional()
      .transform((v) => v || undefined),
  })
  .refine(
    (v) =>
      !["reject", "request_changes", "cancel", "comment"].includes(v.action) ||
      (v.feedback?.length ?? 0) >= 5,
    {
      message: "Write a note for the club (at least 5 characters)",
      path: ["feedback"],
    }
  );

const departmentFields = {
  code: z.string().trim().min(2, "Code is too short").max(20),
  name: z.string().trim().min(2, "Name is too short").max(120),
  branch_codes: z
    .array(z.string().regex(/^[A-Z0-9]{2}$/, "Branch codes look like 05"))
    .max(10)
    .default([]),
};

/** POST /api/admin/departments */
export const createDepartmentSchema = z.strictObject(departmentFields);

/** PATCH /api/admin/departments/[id] */
export const updateDepartmentSchema = z
  .strictObject({
    code: departmentFields.code.optional(),
    name: departmentFields.name.optional(),
    branch_codes: departmentFields.branch_codes.optional(),
    is_active: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: "Nothing to change" });

// ---------------------------------------------------------------------------
// Teams — POST /api/events/[id]/teams
// ---------------------------------------------------------------------------

export const teamActionSchema = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("create"),
    details: studentDetailsSchema.optional(),
    name: z
      .string()
      .trim()
      .min(2, "Team name is too short")
      .max(40, "Team name is too long"),
    ticket_id: uuid.optional(),
  }),
  z.strictObject({
    action: z.literal("join"),
    details: studentDetailsSchema.optional(),
    code: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9]{6}$/, "Invite codes are 6 letters or digits"),
    ticket_id: uuid.optional(),
  }),
  z.strictObject({ action: z.literal("leave") }),
  z.strictObject({
    action: z.literal("remove"),
    email: z.string().trim().email("Not a valid email"),
  }),
]);
export type TeamAction = z.infer<typeof teamActionSchema>;

// ---------------------------------------------------------------------------
// Admin: categories and announcements
// ---------------------------------------------------------------------------

export const createCategorySchema = z.strictObject({
  label: z.string().trim().min(2, "Name is too short").max(60),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z][a-z0-9_]{1,39}$/, "Use lower-case letters, digits and _")
    .optional(),
  sort_order: z.number().int().min(0).max(999).optional(),
});

export const updateCategorySchema = z
  .strictObject({
    label: z.string().trim().min(2).max(60).optional(),
    sort_order: z.number().int().min(0).max(999).optional(),
    is_active: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: "Nothing to change" });

export const announcementSchema = z.strictObject({
  title: z.string().trim().min(3, "Title is too short").max(120),
  body: z.string().trim().min(5, "Write the message").max(4000),
  audience: z.enum(["all", "students", "clubs"]).default("all"),
  event_id: uuid.optional(),
});

/** POST /api/admin/announcements: college-wide, with targeting. */
export const adminAnnouncementSchema = z
  .strictObject({
    title: z.string().trim().min(3, "Title is too short").max(120),
    body: z.string().trim().min(5, "Write the message").max(4000),
    audience: z
      .enum([
        "all",
        "students",
        "clubs",
        "faculty",
        "selected_clubs",
        "departments",
      ])
      .default("all"),
    kind: z
      .enum([
        "general",
        "urgent",
        "deadline",
        "recruitment",
        "policy",
        "reminder",
      ])
      .default("general"),
    targets: z
      .strictObject({
        clubs: z.array(uuid).max(200).optional(),
        departments: z.array(uuid).max(100).optional(),
      })
      .default({}),
    publish_at: z.iso.datetime({ offset: true }).nullable().optional(),
    expires_at: z.iso.datetime({ offset: true }).nullable().optional(),
  })
  .refine(
    (v) =>
      v.audience !== "selected_clubs" || (v.targets.clubs?.length ?? 0) > 0,
    { message: "Pick at least one club", path: ["targets"] }
  )
  .refine(
    (v) =>
      v.audience !== "departments" || (v.targets.departments?.length ?? 0) > 0,
    { message: "Pick at least one department", path: ["targets"] }
  )
  .refine(
    (v) =>
      !v.expires_at ||
      Date.parse(v.expires_at) >
        Math.max(Date.now(), v.publish_at ? Date.parse(v.publish_at) : 0),
    {
      message: "Expiry must be in the future and after publishing",
      path: ["expires_at"],
    }
  );

export const updateAnnouncementSchema = z
  .strictObject({
    id: uuid.optional(),
    title: z.string().trim().min(3).max(120).optional(),
    body: z.string().trim().min(5).max(4000).optional(),
    is_active: z.boolean().optional(),
    expires_at: z.iso.datetime({ offset: true }).nullable().optional(),
  })
  .refine((v) => Object.keys(v).some((k) => k !== "id"), {
    message: "Nothing to change",
  });
