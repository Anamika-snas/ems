/**
 * app/api/me/photo/route.ts
 *
 * The student's own profile photo.
 *   POST (multipart, file) → save it and point users.avatar_url at it
 *   DELETE                 → show initials again
 * The path is built here from the signed-in account, never taken from the
 * browser. JPEG, PNG or WebP up to 2 MB; the file's first bytes are checked,
 * not just the type the browser claims.
 */

import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireStudent } from "@/lib/auth/require-student";
import { badRequest, ok, serverError } from "@/lib/api/response";

export const runtime = "nodejs";

const MAX_BYTES = 2 * 1024 * 1024;

function imageType(b: Buffer) {
  if (b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])))
    return { ext: "jpg", mime: "image/jpeg" };
  if (b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])))
    return { ext: "png", mime: "image/png" };
  if (
    b.subarray(0, 4).toString("latin1") === "RIFF" &&
    b.subarray(8, 12).toString("latin1") === "WEBP"
  )
    return { ext: "webp", mime: "image/webp" };
  return null;
}

async function setAvatar(id: string, avatar_url: string | null) {
  const { error } = await supabaseAdmin
    .from("users")
    .update({ avatar_url, updated_at: new Date().toISOString() })
    .eq("id", id);
  return error;
}

export async function POST(req: Request) {
  const guard = await requireStudent();
  if (guard.error) return guard.error;
  const file = (await req.formData().catch(() => null))?.get("file");
  if (!(file instanceof Blob)) return badRequest("Pick a photo");
  if (file.size > MAX_BYTES) return badRequest("Photos can be up to 2 MB");
  const bytes = Buffer.from(await file.arrayBuffer());
  const type = imageType(bytes);
  if (!type) return badRequest("Use a JPEG, PNG or WebP photo");

  const bucket = supabaseAdmin.storage.from("profile-avatars");
  const { data, error } = await bucket.upload(
    `students/${guard.student.id}/${Date.now()}.${type.ext}`,
    bytes,
    { contentType: type.mime, cacheControl: "3600", upsert: false }
  );
  if (error) {
    logger.error("[me/photo] upload:", error.message);
    return serverError("Could not save the photo");
  }
  const avatar_url = bucket.getPublicUrl(data.path).data.publicUrl;
  if (await setAvatar(guard.student.id, avatar_url))
    return serverError("Could not save the photo");
  return ok({ avatar_url });
}

export async function DELETE() {
  const guard = await requireStudent();
  if (guard.error) return guard.error;
  if (await setAvatar(guard.student.id, null))
    return serverError("Could not remove the photo");
  return ok({ avatar_url: null });
}
