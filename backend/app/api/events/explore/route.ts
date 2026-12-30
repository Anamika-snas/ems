/**
 * app/api/events/explore/route.ts
 *
 * GET → every public event with club, department, popularity and whether
 *       registration is open, for the explore page. Anyone may call it;
 *       a signed-in student also gets their own eligibility and whether
 *       they registered.
 */

import logger from "@/lib/logger";
import { getActor } from "@/lib/auth/actor";
import { loadStudentProfile } from "@/lib/college/student-profile";
import { loadExploreEvents } from "@/lib/student/explore";
import { ok, serverError } from "@/lib/api/response";

export async function GET() {
  const actor = await getActor();
  try {
    const student =
      actor?.role === "student"
        ? {
            email: actor.email,
            departmentId: (await loadStudentProfile(actor.email)).department_id,
          }
        : null;
    return ok({ events: await loadExploreEvents(student) });
  } catch (e) {
    logger.error("[events/explore]", e);
    return serverError("Could not load events");
  }
}
