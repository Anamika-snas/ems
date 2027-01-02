/**
 * app/api/storage/upload/route.ts
 *
 * Secure storage upload endpoint. Accepts a base64 payload and destination path, verifies
 * session authentication, enforces event-level path ownership, and writes the asset to
 * Supabase Storage via the admin client.
 */

import logger from "@/lib/logger";
import { NextRequest } from "next/server";
import { getActor } from "@/lib/auth/actor";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { storageUploadSchema } from "@/lib/api/schemas";
import { authorizeEventStoragePath, CLUB_PREFIX } from "@/lib/api/storage-auth";
import { extractEventTheme } from "@/lib/utils/theme-color.server";
import { CUSTOM_COLORS_KEY, SKY_KEY } from "@/lib/events/sky-themes";
import {
  forbidden,
  ok,
  serverError,
  unauthorized,
  validationError,
} from "@/lib/api/response";

// Node runtime required for Buffer.
export const runtime = "nodejs";

/** Same limit the upload forms show. */
const MAX_FILE = 5 * 1024 * 1024;
/** Photos, PDFs and Word files; never web pages, scripts or SVG. */
const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
  "image/heic",
  "image/heif",
  "image/bmp",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

// path convention: `${eventId}/banners/banner_1x1.<ext>` (see components/event-info/DetailsTab.tsx)
const POSTER_BANNER_PATH = /^([^/]+)\/banners\/banner_1x1\./;

export async function POST(req: NextRequest) {
  // ── 1. Authentication ──────────────────────────────────────────────────────
  const actor = await getActor();
  if (!actor) return unauthorized();

  try {
    const form = await req.formData();

    // ── 2. Validate text fields with Zod ───────────────────────────────────
    const parsed = storageUploadSchema.safeParse({
      bucket: form.get("bucket"),
      path: form.get("path"),
    });
    if (!parsed.success) return validationError(parsed.error.issues);

    const { bucket, path } = parsed.data;

    // ── 3. Verify the file is present ──────────────────────────────────────
    const file = form.get("file");
    if (!(file instanceof Blob)) {
      return validationError([
        { code: "custom", path: ["file"], message: "file is required" },
      ]);
    }

    if (file.size === 0) {
      return validationError([
        { code: "custom", path: ["file"], message: "This file is empty" },
      ]);
    }
    if (file.size > MAX_FILE) {
      return validationError([
        { code: "custom", path: ["file"], message: "Files can be up to 5 MB" },
      ]);
    }
    if (!ALLOWED_TYPES.has(file.type)) {
      return validationError([
        {
          code: "custom",
          path: ["file"],
          message: "Upload a photo, PDF or Word file",
        },
      ]);
    }

    // ── 4. Path ownership enforcement ─────────────────────────────────────
    // Paths are scoped to events. Verify the acting user owns the event
    // at the head of the path.
    const authorized = await authorizeEventStoragePath(path, actor);
    if (!authorized) {
      return forbidden(
        "You do not have permission to upload to this event's storage"
      );
    }

    // Club page photos: images only, up to 5 MB.
    if (path.startsWith(CLUB_PREFIX)) {
      if (!file.type.startsWith("image/") || file.size > 5 * 1024 * 1024) {
        return validationError([
          {
            code: "custom",
            path: ["file"],
            message: "Club photos must be images up to 5 MB",
          },
        ]);
      }
    }

    // ── 5. Upload ──────────────────────────────────────────────────────────
    const buffer = Buffer.from(await file.arrayBuffer());

    const { data, error } = await supabaseAdmin.storage
      .from(bucket)
      .upload(path, buffer, {
        cacheControl: "3600",
        upsert: false,
        contentType: file.type || "application/octet-stream",
      });

    if (error) {
      logger.error("[upload] storage error:", error.message);
      return serverError("Could not save the file");
    }

    const { data: pub } = supabaseAdmin.storage
      .from(bucket)
      .getPublicUrl(data.path);

    const posterMatch = path.match(POSTER_BANNER_PATH);
    if (posterMatch) {
      const eventId = posterMatch[1];
      try {
        const theme = await extractEventTheme(buffer);
        if (theme) {
          // Keep the club's own colour pick (theme_colors.sky, and its three
          // colours when it mixed them itself), if it has one.
          const { data: current } = await supabaseAdmin
            .from("events")
            .select("theme_colors")
            .eq("id", eventId)
            .maybeSingle();
          const picked: Record<string, string> = {};
          for (const key of [SKY_KEY, CUSTOM_COLORS_KEY]) {
            const value = current?.theme_colors?.[key];
            if (typeof value === "string") picked[key] = value;
          }
          const { error: themeError } = await supabaseAdmin
            .from("events")
            .update({ theme_colors: { ...theme, ...picked } })
            .eq("id", eventId);
          if (themeError) {
            logger.error(
              "[upload] Failed to save theme_colors:",
              themeError.message
            );
          }
        }
      } catch (err) {
        logger.error("[upload] Theme extraction failed:", err);
      }
    }

    return ok({ path: data.path, publicUrl: pub.publicUrl });
  } catch (err: unknown) {
    logger.error("[upload] unexpected error:", err);
    return serverError("Could not save the file");
  }
}
