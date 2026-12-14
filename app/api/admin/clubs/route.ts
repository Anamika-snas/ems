/**
 * app/api/admin/clubs/route.ts
 *
 * GET  → every club (removed ones too) with its owner's login state.
 * POST → the admin creates a club and its club login. Clubs can no longer
 *        sign themselves up; this is the only way a club account is made.
 *
 * Shape follows the rest of the app: clubs.id = clubs.owner_id = users.id.
 */

import { audit } from "@/lib/audit/log";
import logger from "@/lib/logger";
import { requireAdmin } from "@/lib/auth/require-admin";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { adminCreateClubSchema } from "@/lib/api/schemas";
import { createClubAccount } from "@/lib/admin/create-club";
import { normalizeClubPage } from "@/lib/clubs/page-settings";
import { clubStatusOf, type ClubStatus } from "@/lib/admin/governance";
import { created, ok, serverError, validationError } from "@/lib/api/response";

export const runtime = "nodejs";

export interface AdminClub {
  id: string;
  name: string | null;
  email: string | null;
  about: string | null;
  avatar_url: string | null;
  cover_url: string;
  category: string;
  established: string;
  president: string;
  owner_id: string | null;
  is_active: boolean;
  status: ClubStatus;
  status_reason: string | null;
  status_changed_at: string | null;
  faculty_coordinator: string | null;
  faculty_coordinator_id: string | null;
  faculty: { id: string; name: string | null; email: string } | null;
  leads: { name: string | null; email: string; role: string }[];
  members: number;
  events: number;
  events_done: number;
  created_at: string;
  owner: { email: string; full_name: string | null; is_active: boolean } | null;
}

export async function GET() {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;

  const [clubsRes, membersRes, eventsRes] = await Promise.all([
    supabaseAdmin.from("clubs").select("*").order("name", { ascending: true }),
    supabaseAdmin
      .from("club_members")
      .select("club_id, role, name, email")
      .eq("status", "active"),
    supabaseAdmin
      .from("events")
      .select("club_id, status, start_datetime, end_datetime"),
  ]);
  if (clubsRes.error) {
    logger.error("[admin/clubs] list error:", clubsRes.error.message);
    return serverError("Could not load clubs");
  }
  const clubs = clubsRes.data ?? [];
  // Members table may not exist yet: counts stay 0.
  const memberRows = membersRes.error ? [] : (membersRes.data ?? []);
  const eventRows = eventsRes.error ? [] : (eventsRes.data ?? []);

  const userIds = [
    ...new Set(
      clubs
        .flatMap((c) => [c.owner_id, c.faculty_coordinator_id])
        .filter(Boolean)
    ),
  ];
  const users = new Map<string, Record<string, unknown>>();
  if (userIds.length) {
    const { data, error } = await supabaseAdmin
      .from("users")
      .select("id, email, full_name, is_active")
      .in("id", userIds);
    if (error) {
      logger.error("[admin/clubs] users error:", error.message);
      return serverError("Could not load clubs");
    }
    for (const u of data ?? []) users.set(u.id, u);
  }

  const now = Date.now();
  const result: AdminClub[] = clubs.map((c) => {
    const page = normalizeClubPage(c.page, false);
    const mine = memberRows.filter((m) => m.club_id === c.id);
    const evs = eventRows.filter((e) => e.club_id === c.id);
    const owner = c.owner_id ? users.get(c.owner_id) : undefined;
    const fac = c.faculty_coordinator_id
      ? users.get(c.faculty_coordinator_id)
      : undefined;
    return {
      id: c.id,
      name: c.name ?? null,
      email: c.email ?? null,
      about: c.about ?? null,
      avatar_url: c.avatar_url ?? null,
      cover_url: page.cover_url,
      category: page.category,
      established: page.established,
      president: page.president,
      owner_id: c.owner_id ?? null,
      is_active: c.is_active !== false,
      status: clubStatusOf(c),
      status_reason: c.status_reason ?? null,
      status_changed_at: c.status_changed_at ?? null,
      faculty_coordinator: c.faculty_coordinator ?? null,
      faculty_coordinator_id: c.faculty_coordinator_id ?? null,
      faculty: fac
        ? {
            id: String(fac.id),
            name: (fac.full_name as string) ?? null,
            email: String(fac.email),
          }
        : null,
      leads: mine
        .filter((m) => m.role === "president" || m.role === "lead")
        .map((m) => ({ name: m.name ?? null, email: m.email, role: m.role })),
      members: mine.length,
      events: evs.length,
      events_done: evs.filter((e) => {
        const end = new Date(e.end_datetime ?? e.start_datetime ?? 0).getTime();
        return e.status === "approved" && end > 0 && end < now;
      }).length,
      created_at: c.created_at,
      owner: owner
        ? {
            email: String(owner.email),
            full_name: (owner.full_name as string) ?? null,
            is_active: owner.is_active !== false,
          }
        : null,
    };
  });
  return ok({ clubs: result });
}

export async function POST(req: Request) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;

  const body = await req.json().catch(() => null);
  const parsed = adminCreateClubSchema.safeParse(body ?? {});
  if (!parsed.success) return validationError(parsed.error.issues);
  const { name, email, password, about } = parsed.data;

  const made = await createClubAccount({ name, email, password, about });
  if (made.error) return made.error;
  const { club } = made;

  await audit({
    actor: { ...guard.admin, role: "admin" },
    action: "club.create",
    entity: "club",
    entityId: club.id,
    details: { name },
  });
  return created({ club });
}
