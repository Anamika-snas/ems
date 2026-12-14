/**
 * lib/admin/oversight.ts  (server only)
 *
 * One loader for the admin / faculty oversight screens (all events,
 * calendar, live monitoring, approvals) so every screen counts the same
 * way. Reads only; scoped to the clubs the staff member may see.
 */

import { supabaseAdmin } from "@/lib/supabase/admin";
import { eventStage, type Stage } from "@/lib/events/lifecycle";
import type { Staff } from "@/lib/auth/require-staff";
import { findClashes, overlaps, type Clash } from "@/lib/admin/governance";

export type OversightEvent = {
  id: string;
  name: string;
  club_id: string | null;
  club_name: string | null;
  department: string | null;
  category: string | null;
  venue: string | null;
  start_datetime: string | null;
  end_datetime: string | null;
  status: string;
  stage: Stage;
  changes_requested: boolean;
  poster: string | null;
  estimated_participants: number | null;
  estimated_budget: number | null;
  registrations: number;
  confirmed: number;
  attended: number;
  capacity: number | null;
  seats_left: number | null;
  submitted_at: string | null;
  updated_at: string | null;
};

export type BookingClash = {
  resource: string;
  a: {
    id: string;
    purpose: string;
    club: string | null;
    status: string;
    starts_at: string;
    ends_at: string;
  };
  b: {
    id: string;
    purpose: string;
    club: string | null;
    status: string;
    starts_at: string;
    ends_at: string;
  };
};

const first = (banners: unknown): string | null => {
  if (!banners || typeof banners !== "object") return null;
  const b = banners as Record<string, unknown>;
  for (const k of ["16:9", "21:9", "1x1"]) {
    if (typeof b[k] === "string" && b[k]) return b[k] as string;
  }
  const any = Object.values(b).find((v) => typeof v === "string" && v);
  return (any as string) ?? null;
};

/**
 * Events with their registration and attendance counts.
 * `range` limits by start date (ISO); events with no date are kept only
 * when no range is given.
 */
export async function loadEvents(
  staff: Staff,
  range?: { from?: string; to?: string }
): Promise<{ events: OversightEvent[]; error?: string }> {
  if (staff.clubIds && !staff.clubIds.length) return { events: [] };

  let q = supabaseAdmin
    .from("events")
    .select("*, clubs(name)")
    .order("start_datetime", { ascending: true })
    .limit(3000);
  if (staff.clubIds) q = q.in("club_id", staff.clubIds);
  if (range?.from) q = q.gte("start_datetime", range.from);
  if (range?.to) q = q.lte("start_datetime", range.to);
  const { data: rows, error } = await q;
  if (error) return { events: [], error: error.message };
  const events = (rows ?? []) as Record<string, unknown>[];
  const ids = events.map((e) => e.id as string);
  if (!ids.length) return { events: [] };

  const [regs, att, tickets, depts] = await Promise.all([
    supabaseAdmin
      .from("event_participants")
      .select("event_id, registration_status, pass_type")
      .in("event_id", ids)
      .limit(50000),
    supabaseAdmin
      .from("event_attendance")
      .select("event_id")
      .in("event_id", ids)
      .limit(50000),
    supabaseAdmin
      .from("event_tickets")
      .select("event_id, available_quantity")
      .in("event_id", ids),
    supabaseAdmin.from("departments").select("id, name"),
  ]);

  const count = new Map<
    string,
    { r: number; c: number; held: number; a: number }
  >();
  const bump = (id: string) => {
    const v = count.get(id) ?? { r: 0, c: 0, held: 0, a: 0 };
    count.set(id, v);
    return v;
  };
  for (const r of regs.data ?? []) {
    const v = bump(r.event_id as string);
    if (r.registration_status === "rejected") continue;
    v.r++;
    if (r.pass_type === "waitlist") continue;
    v.held++;
    if (r.registration_status === "approved") v.c++;
  }
  for (const a of att.data ?? []) bump(a.event_id as string).a++;
  const cap = new Map<string, number>();
  for (const t of tickets.data ?? []) {
    const n = Number(t.available_quantity);
    if (Number.isFinite(n) && n > 0)
      cap.set(t.event_id as string, (cap.get(t.event_id as string) ?? 0) + n);
  }
  const deptName = new Map(
    (depts.data ?? []).map((d) => [d.id as string, d.name as string])
  );

  return {
    events: events.map((e) => {
      const id = e.id as string;
      const c = count.get(id) ?? { r: 0, c: 0, held: 0, a: 0 };
      const capacity =
        cap.get(id) ??
        (Number(e.estimated_participants) > 0
          ? Number(e.estimated_participants)
          : null);
      return {
        id,
        name: (e.name as string) || "Untitled event",
        club_id: (e.club_id as string) ?? null,
        club_name: (e.clubs as { name?: string } | null)?.name ?? null,
        department:
          (e.organising_department_id
            ? deptName.get(e.organising_department_id as string)
            : undefined) ||
          ((e.department as string) ?? null),
        category: (e.category as string) ?? null,
        venue: (e.venue as string) ?? null,
        start_datetime: (e.start_datetime as string) ?? null,
        end_datetime: (e.end_datetime as string) ?? null,
        status: String(e.status ?? "draft"),
        stage: eventStage(e),
        changes_requested: !!e.changes_requested_at && e.status === "rejected",
        poster: first(e.banners),
        estimated_participants: Number(e.estimated_participants) || null,
        estimated_budget: Number(e.estimated_budget) || null,
        registrations: c.r,
        confirmed: c.c,
        attended: c.a,
        capacity,
        seats_left: capacity === null ? null : Math.max(0, capacity - c.held),
        submitted_at: (e.submitted_at as string) ?? null,
        updated_at: (e.updated_at as string) ?? null,
      };
    }),
  };
}

/** Stages that block a venue (drafts and rejected events don't). */
const HOLDS_VENUE: Stage[] = [
  "submitted",
  "under_review",
  "approved",
  "published",
  "registration_open",
  "registration_closed",
  "ongoing",
];

export function eventClashes(events: OversightEvent[]): Clash[] {
  return findClashes(
    events
      .filter((e) => HOLDS_VENUE.includes(e.stage) && e.start_datetime)
      .map((e) => ({
        id: e.id,
        name: e.name,
        club: e.club_name,
        venue: e.venue,
        start: e.start_datetime as string,
        end: e.end_datetime,
      }))
  );
}

/** Pending or approved bookings of one resource that overlap in time. */
export async function bookingClashes(range?: {
  from?: string;
  to?: string;
}): Promise<BookingClash[] | null> {
  let q = supabaseAdmin
    .from("resource_bookings")
    .select(
      "id, resource_id, purpose, status, starts_at, ends_at, resources(name), clubs(name)"
    )
    .in("status", ["pending", "approved"])
    .order("starts_at", { ascending: true })
    .limit(2000);
  if (range?.from) q = q.gte("ends_at", range.from);
  if (range?.to) q = q.lte("starts_at", range.to);
  const { data, error } = await q;
  if (error) return null;
  const out: BookingClash[] = [];
  const rows = (data ?? []) as Record<string, unknown>[];
  const view = (r: Record<string, unknown>) => ({
    id: r.id as string,
    purpose: r.purpose as string,
    club: (r.clubs as { name?: string } | null)?.name ?? null,
    status: r.status as string,
    starts_at: r.starts_at as string,
    ends_at: r.ends_at as string,
  });
  for (let i = 0; i < rows.length; i++)
    for (let j = i + 1; j < rows.length; j++) {
      const a = rows[i];
      const b = rows[j];
      if (a.resource_id !== b.resource_id) continue;
      if (
        overlaps(
          a.starts_at as string,
          a.ends_at as string,
          b.starts_at as string,
          b.ends_at as string
        )
      )
        out.push({
          resource:
            (a.resources as { name?: string } | null)?.name ?? "Resource",
          a: view(a),
          b: view(b),
        });
    }
  return out;
}
