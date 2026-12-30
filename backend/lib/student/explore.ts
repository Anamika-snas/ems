/**
 * lib/student/explore.ts  (server only)
 *
 * Every public event (approved and past its go-live time) with what the
 * explore page and dashboard need: the club, the organising department,
 * how many registered, and whether registration is open. When the caller is
 * a student, also whether they registered and whether they are eligible.
 * Only the listed fields leave the server (never the meeting link).
 */

import "server-only";
import { sharedRead } from "@/lib/shared-read";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { liveFilter } from "@/lib/events/visibility";
import { eventStage } from "@/lib/events/lifecycle";
import { checkRegistration } from "@/lib/events/registration-rules";
import type { ExploreEvent } from "@/types/api";

const PAGE = 1000;

type Page<T> = PromiseLike<{
  data: T[] | null;
  error: { message: string } | null;
  count?: number | null;
}>;

/**
 * Every row, however many pages. When the first page also says how many
 * rows there are, the others are read at the same time.
 */
async function pages<T>(read: (from: number, to: number) => Page<T>) {
  const page = async (from: number) => {
    const { data, error, count } = await read(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    return { rows: data ?? [], count: count ?? 0 };
  };
  const first = await page(0);
  const starts: number[] = [];
  for (let from = PAGE; from < first.count; from += PAGE) starts.push(from);
  const rows = [first, ...(await Promise.all(starts.map(page)))].flatMap(
    (p) => p.rows
  );
  // No total given, or rows added meanwhile: carry on while pages are full.
  while (rows.length && rows.length % PAGE === 0) {
    const more = (await page(rows.length)).rows;
    if (!more.length) break;
    rows.push(...more);
  }
  return rows;
}

/** The part that is the same for everyone: events, departments, seats. */
async function readPublicPart(now: Date) {
  const [events, depts, regs] = await Promise.all([
    pages<Record<string, unknown>>((a, b) =>
      supabaseAdmin
        .from("events")
        .select("*, clubs(name)")
        .eq("status", "approved")
        .or(liveFilter(now))
        .order("start_datetime", { ascending: true })
        .order("id")
        .range(a, b)
    ),
    supabaseAdmin.from("departments").select("id, code"),
    pages<{ event_id: string; pass_type: string | null }>((a, b) =>
      supabaseAdmin
        .from("event_participants")
        .select("event_id, pass_type", { count: "exact" })
        .order("id")
        .range(a, b)
    ),
  ]);
  const deptCode = new Map(
    (depts.data ?? []).map((d) => [d.id as string, d.code as string])
  );
  const taken = new Map<string, number>();
  for (const r of regs)
    if (r.pass_type !== "waitlist")
      taken.set(r.event_id, (taken.get(r.event_id) ?? 0) + 1);
  return { events, deptCode, taken };
}

/** Events this student registered for, read fresh every time. */
async function readMine(email: string) {
  const rows = await pages<{ event_id: string }>((a, b) =>
    supabaseAdmin
      .from("event_participants")
      .select("event_id")
      .ilike("email", email.replace(/[\\%_]/g, "\\$&"))
      .order("id")
      .range(a, b)
  );
  return new Set(rows.map((r) => r.event_id));
}

export async function loadExploreEvents(
  student: { email: string; departmentId: string | null } | null,
  now = new Date()
): Promise<ExploreEvent[]> {
  const [{ events, deptCode, taken }, mine] = await Promise.all([
    sharedRead("explore", 10, () => readPublicPart(now)),
    student ? readMine(student.email) : new Set<string>(),
  ]);

  return events
    .filter((e) => !e.archived_at)
    .map((raw) => {
      const e = raw as Record<string, never> & Record<string, unknown>;
      const id = e.id as string;
      const count = taken.get(id) ?? 0;
      const cap = Number(e.max_participants) || null;
      const teams = e.participation === "team";
      const stage = eventStage(e, now);
      const check = student
        ? checkRegistration(
            e,
            {
              email: student.email,
              role: "student",
              departmentId: student.departmentId,
            },
            // Team events cap the number of teams, checked when one starts.
            teams ? 0 : count,
            now
          ).ok
        : stage === "registration_open" && (teams || !cap || count < cap);
      const clubs = e.clubs as { name: string } | { name: string }[] | null;
      const club = Array.isArray(clubs) ? (clubs[0] ?? null) : clubs;
      const deptId = (e.organising_department_id as string | null) ?? null;
      const s = (k: string) => (e[k] as string | null | undefined) ?? null;
      return {
        id,
        name: s("name") ?? "Event",
        description: s("description"),
        start_datetime: s("start_datetime"),
        end_datetime: s("end_datetime"),
        event_type: s("event_type"),
        theme: s("theme"),
        venue: s("venue"),
        city: s("city"),
        banners: (e.banners as Record<string, string> | null) ?? null,
        status: s("status"),
        category: s("category"),
        theme_colors: (e.theme_colors as Record<string, string> | null) ?? null,
        club,
        club_id: s("club_id"),
        department_id: deptId,
        department: deptId ? (deptCode.get(deptId) ?? null) : null,
        mode:
          e.event_mode === "online" || e.event_mode === "hybrid"
            ? e.event_mode
            : "in_person",
        participation: s("participation") ?? "individual",
        closes_at: s("registration_closes_at") ?? s("start_datetime"),
        target_department_ids: (e.target_department_ids as string[]) ?? [],
        stage,
        registrations: count,
        seats_left: cap && !teams ? Math.max(cap - count, 0) : null,
        can_register: check,
        registered: mine.has(id),
      } satisfies ExploreEvent;
    });
}
