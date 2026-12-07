/**
 * app/api/admin/reports/route.ts
 *
 * GET ?from=YYYY-MM-DD&to=YYYY-MM-DD → the college report for that period
 * (admin only): approved events that started in the period, with their
 * registrations, attendance and winners, by branch, year and club.
 * Dates are college (IST) days, both ends included.
 */

import { z } from "zod";
import logger from "@/lib/logger";
import { requireAdmin } from "@/lib/auth/require-admin";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { buildReport } from "@/lib/reports/college-report";
import { badRequest, ok, serverError } from "@/lib/api/response";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
const querySchema = z
  .object({ from: day, to: day })
  .refine((q) => q.from <= q.to, "From must be on or before To")
  .refine(
    (q) =>
      new Date(q.to).getTime() - new Date(q.from).getTime() <= 3 * 366 * 864e5,
    "Pick at most three years"
  );

const IST = "+05:30";
const PAGE = 1000;
const CHUNK = 150;

/**
 * Every row of `table` for these events. Chunks the id list (URL length)
 * and pages past PostgREST's 1000-row cap.
 */
async function rowsFor<T>(table: string, columns: string, ids: string[]) {
  const out: T[] = [];
  for (let i = 0; i < ids.length; i += CHUNK) {
    const chunk = ids.slice(i, i + CHUNK);
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supabaseAdmin
        .from(table)
        .select(columns)
        .in("event_id", chunk)
        .order("id", { ascending: true })
        .range(from, from + PAGE - 1);
      if (error) throw new Error(`${table}: ${error.message}`);
      out.push(...((data ?? []) as T[]));
      if (!data || data.length < PAGE) break;
    }
  }
  return out;
}

export async function GET(req: Request) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;

  const url = new URL(req.url);
  const q = querySchema.safeParse({
    from: url.searchParams.get("from") ?? "",
    to: url.searchParams.get("to") ?? "",
  });
  if (!q.success) return badRequest(q.error.issues[0]?.message ?? "Bad dates");
  const { from, to } = q.data;

  try {
    const { data: rows, error } = await supabaseAdmin
      .from("events")
      .select("id, name, start_datetime, venue, hosted, clubs(name)")
      .eq("status", "approved")
      .gte("start_datetime", `${from}T00:00:00${IST}`)
      .lte("start_datetime", `${to}T23:59:59.999${IST}`)
      .order("start_datetime", { ascending: true })
      .limit(5000);
    if (error) throw new Error(`events: ${error.message}`);

    const events = (rows ?? []).map((e) => {
      const club = Array.isArray(e.clubs) ? e.clubs[0] : e.clubs;
      return {
        id: e.id as string,
        name: e.name as string,
        start_datetime: e.start_datetime as string | null,
        venue: e.venue as string | null,
        hosted: e.hosted as string | null,
        club_name: (club as { name?: string } | null)?.name ?? null,
      };
    });
    const ids = events.map((e) => e.id);

    const [registrations, attendance, winners] = await Promise.all([
      rowsFor<{
        event_id: string;
        email: string | null;
        registration_status: string | null;
        pass_type: string | null;
      }>(
        "event_participants",
        "event_id, email, registration_status, pass_type",
        ids
      ),
      rowsFor<{
        event_id: string;
        roll_no: string | null;
        email: string | null;
        branch: string | null;
        year_of_study: number | null;
      }>(
        "event_attendance",
        "event_id, roll_no, email, branch, year_of_study",
        ids
      ),
      rowsFor<{
        event_id: string;
        position: number;
        prize: string | null;
        name: string;
        roll_no: string | null;
        team_name: string | null;
        branch: string | null;
        year_of_study: number | null;
        section: string | null;
      }>(
        "event_winners",
        "event_id, position, prize, name, roll_no, team_name, branch, year_of_study, section",
        ids
      ),
    ]);

    return ok({
      from,
      to,
      report: buildReport({ events, registrations, attendance, winners }),
    });
  } catch (e) {
    logger.error(
      "[admin/reports] load error:",
      e instanceof Error ? e.message : e
    );
    return serverError("Could not build the report");
  }
}
