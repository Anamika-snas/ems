/**
 * app/api/events/[id]/submit/route.ts
 *
 * POST → the owning club (or the admin) sends a draft, or an event the admin
 * sent back, for review. Refused with a list of what to fill in when the
 * event is incomplete (lib/events/submit-check.ts).
 */

import logger from "@/lib/logger";
import { audit } from "@/lib/audit/log";
import { getActor } from "@/lib/auth/actor";
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireEventManager } from "@/lib/auth/require-event-manager";
import { submitProblems } from "@/lib/events/submit-check";
import { conflict, notFound, ok, serverError } from "@/lib/api/response";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_req: Request, { params }: RouteContext) {
  const { id } = await params;
  const guard = await requireEventManager(id);
  if (guard.error) return guard.error;

  const { data: event, error } = await supabaseAdmin
    .from("events")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) {
    logger.error("[submit] load error:", error.message);
    return serverError("Could not submit the event");
  }
  if (!event) return notFound("Event not found");

  if (event.status === "pending_approval" || event.status === "under_review") {
    return conflict("This event is already with the admin");
  }
  if (event.status === "approved")
    return conflict("This event is already approved");
  if (event.status === "cancelled")
    return conflict("This event was cancelled, so it can't be submitted");

  const problems = submitProblems(event);
  if (problems.length) {
    return NextResponse.json(
      { error: "Fill in the missing details first", problems },
      { status: 400 }
    );
  }

  const { data: saved, error: upErr } = await supabaseAdmin
    .from("events")
    .update({
      status: "pending_approval",
      submitted_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .in("status", ["draft", "rejected"])
    .select("id");
  if (upErr) {
    logger.error("[submit] update error:", upErr.message);
    return serverError("Could not submit the event");
  }
  if (!saved?.length)
    return conflict("The event just changed. Reload the page and try again.");
  const actor = await getActor();
  if (actor) {
    await audit({
      actor,
      action: "event.submit",
      entity: "event",
      entityId: id,
      details: { name: event.name },
    });
  }
  return ok({ status: "pending_approval" });
}
