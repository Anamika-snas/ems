"use client";

/**
 * Club photo upload (browser). Stores under clubs/<clubId>/… through
 * /api/storage/upload, which lets only that club or the admin write there.
 */

export const MAX_PHOTO_MB = 5;

export type ClubPhotoKind =
  | "logo"
  | "cover"
  | "gallery"
  | "block"
  | "past"
  | "team"
  | "achievement"
  | "activity"
  | "session";

/** Uploads one image to clubs/<clubId>/<kind>-<time>.<ext>; returns its URL. */
export async function uploadClubPhoto(
  clubId: string,
  file: File,
  kind: ClubPhotoKind
): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Pick an image file.");
  if (file.size > MAX_PHOTO_MB * 1024 * 1024)
    throw new Error(`Photos can be up to ${MAX_PHOTO_MB} MB.`);
  const ext =
    file.name
      .split(".")
      .pop()
      ?.toLowerCase()
      .replace(/[^a-z0-9]/g, "") || "jpg";
  const fd = new FormData();
  fd.append("bucket", "event-assets");
  fd.append(
    "path",
    `clubs/${clubId}/${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`
  );
  fd.append("file", file);
  const res = await fetch("/api/storage/upload", { method: "POST", body: fd });
  const j = await res.json().catch(() => ({}));
  const url: string | undefined = j?.data?.publicUrl;
  if (!res.ok || !url) throw new Error(j?.error || "Upload failed.");
  return url;
}
