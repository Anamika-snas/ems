/** Venues and equipment: shared by the resource and booking routes. */

import { z } from "zod";

export const RESOURCE_KINDS = [
  "auditorium",
  "seminar_hall",
  "classroom",
  "lab",
  "sports",
  "projector",
  "camera",
  "sound",
  "photography",
  "other",
] as const;

export const RESOURCE_LABEL: Record<(typeof RESOURCE_KINDS)[number], string> = {
  auditorium: "Auditorium",
  seminar_hall: "Seminar hall",
  classroom: "Classroom",
  lab: "Computer lab",
  sports: "Sports facility",
  projector: "Projector",
  camera: "Camera",
  sound: "Sound system",
  photography: "Photography kit",
  other: "Other",
};

export const resourceSchema = z.strictObject({
  name: z.string().trim().min(2).max(120),
  kind: z.enum(RESOURCE_KINDS),
  location: z.string().trim().max(160).optional(),
  capacity: z.coerce
    .number()
    .int()
    .positive()
    .max(100000)
    .nullable()
    .optional(),
  quantity: z.coerce.number().int().positive().max(1000).default(1),
  notes: z.string().trim().max(500).optional(),
  is_active: z.boolean().optional(),
});

/** An edit: only what was sent changes (no default quantity). */
export const resourceEditSchema = resourceSchema.partial().extend({
  quantity: z.coerce.number().int().positive().max(1000).optional(),
});

export const bookingSchema = z
  .strictObject({
    resource_id: z.uuid(),
    event_id: z.uuid().nullable().optional(),
    purpose: z.string().trim().min(3).max(500),
    starts_at: z.iso.datetime({ offset: true }),
    ends_at: z.iso.datetime({ offset: true }),
  })
  .refine((b) => Date.parse(b.ends_at) > Date.parse(b.starts_at), {
    message: "End must be after start",
    path: ["ends_at"],
  })
  .refine((b) => Date.parse(b.ends_at) - Date.parse(b.starts_at) <= 7 * 864e5, {
    message: "A booking can be at most 7 days long",
    path: ["ends_at"],
  });

export const BOOKING_COLS =
  "id, resource_id, club_id, event_id, purpose, starts_at, ends_at, status, remarks, decided_at, created_at, resources(name, kind, location), clubs(name), events(name)";

/** Postgres exclusion-constraint violation (two approved overlaps). */
export const OVERLAP = "23P01";
