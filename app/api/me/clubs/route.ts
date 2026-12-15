/**
 * app/api/me/clubs/route.ts
 *
 * GET → the student's clubs: ones they follow, ones they joined (with
 *       their role) and their applications with status.
 */

import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireStudent } from "@/lib/auth/require-student";
import { ok } from "@/lib/api/response";

type Joined = { clubs: { name: string } | { name: string }[] | null };
const clubName = (r: Joined) =>
  (Array.isArray(r.clubs) ? r.clubs[0] : r.clubs)?.name ?? "Club";

export async function GET() {
  const guard = await requireStudent();
  if (guard.error) return guard.error;
  const id = guard.student.id;
  const [follows, members, applications] = await Promise.all([
    supabaseAdmin
      .from("club_follows")
      .select("club_id, clubs(name)")
      .eq("user_id", id),
    supabaseAdmin
      .from("club_members")
      .select("club_id, role, joined_at, clubs(name)")
      .eq("user_id", id)
      .eq("status", "active"),
    supabaseAdmin
      .from("club_applications")
      .select("id, club_id, status, review_note, created_at, clubs(name)")
      .eq("user_id", id)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);
  // A missing table (migration not run) reads as an empty list.
  return ok({
    following: (
      (follows.data ?? []) as unknown as (Joined & { club_id: string })[]
    ).map((f) => ({ club_id: f.club_id, name: clubName(f) })),
    member_of: (
      (members.data ?? []) as unknown as (Joined & {
        club_id: string;
        role: string;
        joined_at: string;
      })[]
    ).map((m) => ({
      club_id: m.club_id,
      role: m.role,
      joined_at: m.joined_at,
      name: clubName(m),
    })),
    applications: (
      (applications.data ?? []) as unknown as (Joined & {
        id: string;
        club_id: string;
        status: string;
        review_note: string | null;
        created_at: string;
      })[]
    ).map(({ clubs, ...a }) => ({ ...a, name: clubName({ clubs }) })),
  });
}
