/**
 * lib/reports/load-report.ts
 *
 * Loads the college report for a period: approved events that started in it,
 * with registrations, attendance and winners. With a clubId, only that
 * club's events (club reports). Server only: uses the service key.
 */

import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { isRealDate } from "@/lib/utils/real-date";
import { readAll } from "@/lib/supabase/read-all";
import { buildReport } from "@/lib/reports/college-report";

const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
  .refine(isRealDate, "Pick a date that exists");
export const reportQuerySchema = z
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

export async function loadReport(from: string, to: string, clubId?: string) {
  const { data: rows, error } = await readAll((a, b) => {
    let query = supabaseAdmin
      .from("events")
      .select("id, name, start_datetime, venue, hosted, clubs(name)")
      .eq("status", "approved");
    if (clubId) query = query.eq("club_id", clubId);
    return query
      .gte("start_datetime", `${from}T00:00:00${IST}`)
      .lte("start_datetime", `${to}T23:59:59.999${IST}`)
      .order("start_datetime", { ascending: true })
      .order("id")
      .range(a, b);
  });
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

  return buildReport({ events, registrations, attendance, winners });
}
