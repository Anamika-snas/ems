/**
 * lib/events/poster-upload.ts
 *
 * Browser helpers shared by the create and edit event forms: check a poster
 * file against its slot, upload it, and attach it to events.banners without
 * touching the other posters. Every function throws an Error whose message is
 * safe to show to the club admin.
 */

import logger from "@/lib/logger";
import { db } from "@/lib/data/client";
import {
  posterExt,
  posterProblem,
  readImageSize,
  type PosterSlot,
} from "@/lib/events/posters";

export type Banners = Record<string, string>;

/** Null when the file is fine for this slot, else the reason (see posters.ts). */
export async function checkPosterFile(
  slot: PosterSlot,
  file: File
): Promise<string | null> {
  const dims = file.type.startsWith("image/")
    ? await readImageSize(file)
    : null;
  return posterProblem(slot, file, dims);
}

async function saveBanners(eventId: string, next: Banners): Promise<Banners> {
  const { error } = await db
    .from("events")
    .update({ banners: next })
    .eq("id", eventId);
  if (error) {
    logger.error("[poster] banners save failed:", error.message);
    throw new Error("Uploaded, but couldn't attach it to the event.");
  }
  return next;
}

/** Uploads `file` as this slot's poster. Returns the event's new banners. */
export async function uploadPoster(args: {
  eventId: string;
  slot: PosterSlot;
  file: File;
  current: Banners | null | undefined;
}): Promise<Banners> {
  const { eventId, slot, file, current } = args;
  const fd = new FormData();
  fd.append("bucket", "event-assets");
  // Uploads never overwrite (upsert is off), so each upload gets a new name.
  fd.append(
    "path",
    `${eventId}/banners/${slot.file}-${Date.now()}.${posterExt(file.type)}`
  );
  fd.append("file", file);
  const res = await fetch("/api/storage/upload", { method: "POST", body: fd });
  const j = await res.json().catch(() => ({}));
  // API success bodies are { data: { path, publicUrl } }.
  const url: unknown = j?.data?.publicUrl;
  if (!res.ok || typeof url !== "string" || !url) {
    throw new Error(typeof j?.error === "string" ? j.error : "Upload failed.");
  }
  return saveBanners(eventId, { ...(current ?? {}), [slot.shape]: url });
}

/** Takes this slot's poster off the event (the other posters stay). */
export async function removePoster(args: {
  eventId: string;
  slot: PosterSlot;
  current: Banners | null | undefined;
}): Promise<Banners> {
  const next = { ...(args.current ?? {}) };
  delete next[args.slot.shape];
  return saveBanners(args.eventId, next);
}
