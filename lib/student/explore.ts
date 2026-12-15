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
import { supabaseAdmin } from "@/lib/supabase/admin";
import { liveFilter } from "@/lib/events/visibility";
import { eventStage, type Stage } from "@/lib/events/lifecycle";
import { checkRegistration } from "@/lib/events/registration-rules";

export type ExploreEvent = {
  id: string;
  name: string;
  description: string | null;
  start_datetime: string | null;
  end_datetime: string | null;
  event_type: string | null;
  theme: string | null;
  venue: string | null;
  city: string | null;
  banners: Record<string, string> | null;
  status: string | null;
  category: string | null;
  theme_colors: Record<string, string> | null;
  club: { name: string } | null;
  club_id: string | null;
  department_id: string | null;
  department: string | null;
  mode: "in_person" | "online" | "hybrid";
  participation: string;
  closes_at: string | null;
  target_department_ids: string[];
  stage: Stage;
  registrations: number;
  seats_left: number | null;
  /** Registration is open (for this student, when signed in as one). */
  can_register: boolean;
  registered: boolean;
};

const PAGE = 1000;

async function pages<T>(
  read: (
    from: number,
    to: number
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>
) {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await read(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return rows;
  }
}

export async function loadExploreEvents(
  student: { email: string; departmentId: string | null } | null,
  now = new Date()
): Promise<ExploreEvent[]> {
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
    pages<{ event_id: string; email: string; pass_type: string | null }>(
      (a, b) =>
        supabaseAdmin
          .from("event_participants")
          .select("event_id, email, pass_type")
          .order("id")
          .range(a, b)
    ),
  ]);
  const deptCode = new Map(
    (depts.data ?? []).map((d) => [d.id as string, d.code as string])
  );
  const taken = new Map<string, number>();
  const mine = new Set<string>();
  const me = student?.email.toLowerCase();
  for (const r of regs) {
    if (r.pass_type !== "waitlist")
      taken.set(r.event_id, (taken.get(r.event_id) ?? 0) + 1);
    if (me && String(r.email).toLowerCase() === me) mine.add(r.event_id);
  }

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
