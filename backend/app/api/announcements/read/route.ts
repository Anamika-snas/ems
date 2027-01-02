/**
 * app/api/announcements/read/route.ts
 *
 * POST { ids: uuid[] } → marks those announcements read for the signed-in
 * user. Repeat calls are harmless. Quietly does nothing before the
 * operations migration (no read-receipt table yet).
 */

import { z } from "zod";
import { getActor } from "@/lib/auth/actor";
import { supabaseAdmin } from "@/lib/supabase/admin";
import {
  ok,
  SIGNED_OUT,
  unauthorized,
  validationError,
} from "@/lib/api/response";

const schema = z.strictObject({ ids: z.array(z.uuid()).min(1).max(100) });

export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor) return unauthorized(SIGNED_OUT);
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return validationError(parsed.error.issues);
  const { error } = await supabaseAdmin.from("announcement_reads").upsert(
    parsed.data.ids.map((id) => ({ announcement_id: id, user_id: actor.id })),
    { onConflict: "announcement_id,user_id", ignoreDuplicates: true }
  );
  // 23503: an id that no longer exists. Not worth failing the page for.
  return ok({ saved: !error });
}
