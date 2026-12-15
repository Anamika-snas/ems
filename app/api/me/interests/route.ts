/**
 * app/api/me/interests/route.ts
 *
 * Event categories the student likes; used to suggest events.
 *   GET → { available, interests }    PUT { interests: string[] }
 */

import { z } from "zod";
import logger from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireStudent } from "@/lib/auth/require-student";
import { interestsSchema } from "@/lib/student/schemas";
import { ok, serverError, validationError } from "@/lib/api/response";

export async function GET() {
  const guard = await requireStudent();
  if (guard.error) return guard.error;
  const { data, error } = await supabaseAdmin
    .from("users")
    .select("interests")
    .eq("id", guard.student.id)
    .maybeSingle();
  if (error) return ok({ available: false, interests: [] });
  return ok({ available: true, interests: data?.interests ?? [] });
}

export async function PUT(req: Request) {
  const guard = await requireStudent();
  if (guard.error) return guard.error;
  const parsed = z
    .strictObject({ interests: interestsSchema })
    .safeParse(await req.json().catch(() => null));
  if (!parsed.success) return validationError(parsed.error.issues);
  const { error } = await supabaseAdmin
    .from("users")
    .update({ interests: parsed.data.interests })
    .eq("id", guard.student.id);
  if (error) {
    logger.error("[me/interests]", error.message);
    return serverError("Could not save your interests");
  }
  return ok(parsed.data);
}
