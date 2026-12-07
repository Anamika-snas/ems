/**
 * app/api/data/route.ts
 *
 * POST → one query from the browser's `db` client (lib/data/client.ts),
 * checked against the row rules in lib/data/policies.ts and run with the
 * server key. Signed-in, not blocked, callers only.
 */

import logger from "@/lib/logger";
import { getActor } from "@/lib/auth/actor";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { dataRequestSchema, runDataRequest } from "@/lib/data/gateway";
import { NextResponse } from "next/server";
import { unauthorized, validationError } from "@/lib/api/response";

export const runtime = "nodejs";

const SAFE_CODES = new Set(["42703", "PGRST204", "23505", "23503", "23514"]);

export async function POST(req: Request) {
  const actor = await getActor();
  if (!actor) return unauthorized("Sign in to do this");

  const body = await req.json().catch(() => null);
  const parsed = dataRequestSchema.safeParse(body ?? {});
  if (!parsed.success) return validationError(parsed.error.issues);

  const result = await runDataRequest(supabaseAdmin, actor, parsed.data);
  if (result.status === 200) {
    return NextResponse.json({ data: result.data });
  }
  if (result.status === 500) {
    // Database details stay in the server log.
    logger.error(
      `[data] ${parsed.data.action} ${parsed.data.table} failed:`,
      result.error
    );
    // Codes the UI reacts to (missing column, duplicate value) are passed on.
    const code =
      result.code && SAFE_CODES.has(result.code) ? result.code : undefined;
    return NextResponse.json(
      { error: "Database error", code },
      { status: 500 }
    );
  }
  if (result.status === 403) {
    logger.warn(
      `[data] refused ${actor.role} ${actor.id}: ${parsed.data.action} ${parsed.data.table}`
    );
  }
  return NextResponse.json({ error: result.error }, { status: result.status });
}
