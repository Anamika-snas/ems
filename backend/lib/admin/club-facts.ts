/**
 * lib/admin/club-facts.ts  (server only)
 *
 * What each club did in a semester, counted from EMS rows: events held,
 * confirmed registrations, check-ins, members, posts, winners,
 * certificates and budget. Used by Club performance and Semester reviews.
 */

import { supabaseAdmin } from "@/lib/supabase/admin";
import { readAllIn } from "@/lib/supabase/read-all";
import type { Staff } from "@/lib/auth/require-staff";
import { semesterRange, type ClubFacts } from "@/lib/admin/governance";

const endMs = (e: {
  end_datetime?: string | null;
  start_datetime?: string | null;
}) => new Date(e.end_datetime ?? e.start_datetime ?? 0).getTime();

export async function factsFor(
  staff: Pick<Staff, "clubIds">,
  semester: string
): Promise<{ facts: ClubFacts[]; eventIds: string[] } | { error: string }> {
  const range = semesterRange(semester);
  if (!range) return { error: "bad semester" };
  const from = `${range.from}T00:00:00+05:30`;
  const to = `${range.to}T23:59:59+05:30`;
  const now = Date.now();

  let clubsQ = supabaseAdmin.from("clubs").select("*").order("name");
  if (staff.clubIds)
    clubsQ = clubsQ.in(
      "id",
      staff.clubIds.length
        ? staff.clubIds
        : ["00000000-0000-0000-0000-000000000000"]
    );
  const { data: clubs, error: cErr } = await clubsQ;
  if (cErr) return { error: cErr.message };
  const ids = (clubs ?? []).map((c) => c.id as string);
  if (!ids.length) return { facts: [], eventIds: [] };

  const { data: evs, error: eErr } = await readAllIn(ids, (part, a, b) =>
    supabaseAdmin
      .from("events")
      .select("id, club_id, status, start_datetime, end_datetime")
      .in("club_id", part)
      .eq("status", "approved")
      .gte("start_datetime", from)
      .lte("start_datetime", to)
      .order("id")
      .range(a, b)
  );
  if (eErr) return { error: eErr.message };
  const held = (evs ?? []).filter((e) => endMs(e) < now);
  const eventIds = held.map((e) => e.id as string);
  const clubOf = new Map(
    held.map((e) => [e.id as string, e.club_id as string])
  );

  const none = { data: [] as Record<string, unknown>[], error: null };
  const [regs, att, members, posts, winners, certs, budgets, spent] =
    await Promise.all([
      eventIds.length
        ? readAllIn(eventIds, (part, a, b) =>
            supabaseAdmin
              .from("event_participants")
              .select("event_id, registration_status, pass_type")
              .in("event_id", part)
              .order("id")
              .range(a, b)
          )
        : none,
      eventIds.length
        ? readAllIn(eventIds, (part, a, b) =>
            supabaseAdmin
              .from("event_attendance")
              .select("event_id")
              .in("event_id", part)
              .order("id")
              .range(a, b)
          )
        : none,
      readAllIn(ids, (part, a, b) =>
        supabaseAdmin
          .from("club_members")
          .select("club_id")
          .in("club_id", part)
          .eq("status", "active")
          .lte("joined_at", to)
          .order("id")
          .range(a, b)
      ),
      supabaseAdmin
        .from("club_activities")
        .select("club_id")
        .in("club_id", ids)
        .gte("publish_at", from)
        .lte("publish_at", to),
      eventIds.length
        ? supabaseAdmin
            .from("event_winners")
            .select("event_id")
            .in("event_id", eventIds)
        : none,
      eventIds.length
        ? readAllIn(eventIds, (part, a, b) =>
            supabaseAdmin
              .from("event_certificates")
              .select("*")
              .in("event_id", part)
              .eq("status", "published")
              .order("id")
              .range(a, b)
          )
        : none,
      supabaseAdmin
        .from("club_budgets")
        .select("club_id, allocated")
        .in("club_id", ids)
        .eq("semester", semester),
      supabaseAdmin
        .from("budget_requests")
        .select("club_id, amount_approved, status")
        .in("club_id", ids)
        .eq("semester", semester)
        .in("status", ["approved", "partial"]),
    ]);

  // Optional tables (members, activities, budgets, certificates) may not
  // exist yet: their counts stay 0 rather than failing the report.
  const tally = (
    rows: Record<string, unknown>[] | null,
    key: (r: Record<string, unknown>) => string | undefined,
    amount: (r: Record<string, unknown>) => number = () => 1
  ) => {
    const m = new Map<string, number>();
    for (const r of rows ?? []) {
      const k = key(r);
      if (k) m.set(k, (m.get(k) ?? 0) + amount(r));
    }
    return m;
  };
  const viaEvent = (r: Record<string, unknown>) =>
    clubOf.get(r.event_id as string);
  const confirmed = tally(
    ((regs.data ?? []) as Record<string, unknown>[]).filter(
      (r) => r.registration_status === "approved" && r.pass_type !== "waitlist"
    ),
    viaEvent
  );
  const attended = tally(att.data as Record<string, unknown>[], viaEvent);
  const memberN = tally(
    members.error ? [] : members.data,
    (r) => r.club_id as string
  );
  const postN = tally(
    posts.error ? [] : posts.data,
    (r) => r.club_id as string
  );
  const winN = tally(winners.data as Record<string, unknown>[], viaEvent);
  const certN = tally(
    certs.error
      ? []
      : ((certs.data ?? []) as Record<string, unknown>[]).filter(
          (c) => !c.revoked_at
        ),
    viaEvent
  );
  const alloc = tally(
    budgets.error ? [] : budgets.data,
    (r) => r.club_id as string,
    (r) => Number(r.allocated) || 0
  );
  const used = tally(
    spent.error ? [] : spent.data,
    (r) => r.club_id as string,
    (r) => Number(r.amount_approved) || 0
  );
  const evN = tally(
    held as Record<string, unknown>[],
    (r) => r.club_id as string
  );

  const facts: ClubFacts[] = (clubs ?? []).map((c) => {
    const id = c.id as string;
    return {
      club_id: id,
      name: (c.name as string) || "Unnamed club",
      events: evN.get(id) ?? 0,
      registrations: confirmed.get(id) ?? 0,
      attended: attended.get(id) ?? 0,
      members: memberN.get(id) ?? 0,
      activity_posts: postN.get(id) ?? 0,
      winners_declared: winN.get(id) ?? 0,
      certificates: certN.get(id) ?? 0,
      collaborations: 0,
      budget_allocated: alloc.get(id) ?? 0,
      budget_spent: used.get(id) ?? 0,
    };
  });
  return { facts, eventIds };
}
