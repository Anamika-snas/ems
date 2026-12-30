import { z } from "zod";

export const CHAT_MESSAGE_LIMIT = 1000;
export const CHAT_HISTORY_LIMIT = 6;
const eventId = z.string().regex(/^[\w-]{1,128}$/);

export const chatRequestSchema = z.object({
  message: z.string().trim().min(1).max(CHAT_MESSAGE_LIMIT),
  conversation_id: z.string().uuid().optional(),
  conversation_history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(8000),
      })
    )
    .max(CHAT_HISTORY_LIMIT),
  event_id: eventId.optional(),
  catalog_event_id: eventId.optional(),
});

export const chatResponseSchema = z.object({
  status: z.enum(["success", "out_of_scope"]),
  conversation_id: z.string().uuid(),
  answer: z.string().min(1),
  catalog_event_id: eventId.optional(),
  suggestions: z.array(z.string()).default([]),
  events: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        category: z.string(),
        description: z.string(),
        schedule: z.string().optional(),
        venue: z.string().optional(),
        registration: z.string().optional(),
        href: z
          .string()
          .regex(/^\/events\/[\w-]+$/)
          .optional(),
      })
    )
    .default([]),
  sources: z
    .array(z.object({ title: z.string(), url: z.string().nullish() }))
    .default([]),
});

export type ChatReply = z.infer<typeof chatResponseSchema>;
