/**
 * app/api/admin/bookings/route.ts
 *
 * GET ?status=&from=&to= → { available, bookings, clashes }
 *   clashes: for each pending booking, the approved or other pending
 *   bookings of the same resource that overlap it.
 * POST bookingSchema + { club_id? } → the admin books a resource directly
 *   (approved at once; "assign resources")
 * PATCH { id, action: approve | reject | cancel, remarks? }
 *   approve is refused when it would double-book: the database's
 *   exclusion constraint makes this safe even for two admins at once.
 */

import { z } from "zod";
import { audit } from "@/lib/audit/log";
import logger from "@/lib/logger";
import { requireAdmin } from "@/lib/auth/require-admin";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { isMissing } from "@/lib/auth/require-staff";
import { isRealDate } from "@/lib/utils/real-date";
import { overlaps } from "@/lib/admin/governance";
import { BOOKING_COLS, OVERLAP, bookingSchema } from "@/lib/admin/resources";
import {
  badRequest,
  conflict,
  created,
  notFound,
  ok,
  serverError,
  validationError,
} from "@/lib/api/response";

type Row = Record<string, unknown> & {
  id: string;
  resource_id: string;
  status: string;
  starts_at: string;
  ends_at: string;
};

export async function GET(req: Request) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;
  const url = new URL(req.url);
  const status = url.searchParams.get("status");
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  if ((from && !isRealDate(from)) || (to && !isRealDate(to)))
    return badRequest("Invalid date");

  let q = supabaseAdmin
    .from("resource_bookings")
    .select(BOOKING_COLS)
    .order("starts_at", { ascending: true })
    .limit(1000);
  if (status && status !== "all") q = q.eq("status", status);
  if (from) q = q.gt("ends_at", from);
  if (to) q = q.lt("starts_at", to);
  const { data, error } = await q;
  if (error) {
    if (isMissing(error.code))
      return ok({ available: false, bookings: [], clashes: {} });
    logger.error("[admin/bookings]", error.message);
    return serverError("Could not load bookings");
  }
  const rows = (data ?? []) as unknown as Row[];
  const pending = rows.filter((r) => r.status === "pending");
  // Compare against every live booking of the same resources, not only the
  // filtered list, so the warning is right whatever filter is on screen.
  const resIds = [...new Set(pending.map((r) => r.resource_id))];
  const { data: live } = resIds.length
    ? await supabaseAdmin
        .from("resource_bookings")
        .select(
          "id, resource_id, status, starts_at, ends_at, purpose, clubs(name)"
        )
        .in("resource_id", resIds)
        .in("status", ["pending", "approved"])
    : { data: [] };
  const clashes: Record<
    string,
    {
      id: string;
      status: string;
      purpose: string;
      club: string | null;
      starts_at: string;
      ends_at: string;
    }[]
  > = {};
  for (const p of pending) {
    const hits = ((live ?? []) as unknown as Row[]).filter(
      (o) =>
        o.id !== p.id &&
        o.resource_id === p.resource_id &&
        overlaps(p.starts_at, p.ends_at, o.starts_at, o.ends_at)
    );
    if (hits.length)
      clashes[p.id] = hits.map((o) => ({
        id: o.id,
        status: o.status,
        purpose: o.purpose as string,
        club: (o.clubs as { name?: string } | null)?.name ?? null,
        starts_at: o.starts_at,
        ends_at: o.ends_at,
      }));
  }
  return ok({ available: true, bookings: rows, clashes });
}

export async function POST(req: Request) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;
  const body = (await req.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  const { club_id, ...rest } = body ?? {};
  const clubId = z.uuid().nullable().optional().safeParse(club_id);
  if (!clubId.success) return badRequest("Invalid club");
  const parsed = bookingSchema.safeParse(rest);
  if (!parsed.success) return validationError(parsed.error.issues);
  const now = new Date().toISOString();
  const { data, error } = await supabaseAdmin
    .from("resource_bookings")
    .insert({
      ...parsed.data,
      event_id: parsed.data.event_id ?? null,
      club_id: clubId.data ?? null,
      status: "approved",
      requested_by: guard.admin.id,
      decided_by: guard.admin.id,
      decided_at: now,
    })
    .select(BOOKING_COLS)
    .single();
  if (error) {
    if (error.code === OVERLAP)
      return conflict("Already booked for part of that time");
    if (isMissing(error.code)) return badRequest("Bookings are not set up yet");
    logger.error("[admin/bookings] insert:", error.message);
    return serverError("Could not book");
  }
  await audit({
    actor: { ...guard.admin, role: "admin" },
    action: "booking.assign",
    entity: "resource",
    entityId: parsed.data.resource_id,
    details: {
      booking_id: data.id,
      purpose: parsed.data.purpose,
      starts_at: parsed.data.starts_at,
      ends_at: parsed.data.ends_at,
    },
  });
  return created({ booking: data });
}

const decideSchema = z.strictObject({
  id: z.uuid(),
  action: z.enum(["approve", "reject", "cancel"]),
  remarks: z.string().trim().max(500).optional(),
});

export async function PATCH(req: Request) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;
  const parsed = decideSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return validationError(parsed.error.issues);
  const { id, action, remarks } = parsed.data;
  if (action === "reject" && !remarks) return badRequest("Give a reason");

  const { data: before } = await supabaseAdmin
    .from("resource_bookings")
    .select("id, status, resource_id, purpose, club_id")
    .eq("id", id)
    .maybeSingle();
  if (!before) return notFound("Booking not found");
  const allowed: Record<string, string[]> = {
    approve: ["pending"],
    reject: ["pending"],
    cancel: ["pending", "approved"],
  };
  if (!allowed[action].includes(before.status))
    return conflict(`A ${before.status} booking can't be ${action}d`);

  const status =
    action === "approve"
      ? "approved"
      : action === "reject"
        ? "rejected"
        : "cancelled";
  const { data, error } = await supabaseAdmin
    .from("resource_bookings")
    .update({
      status,
      remarks: remarks ?? null,
      decided_by: guard.admin.id,
      decided_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("status", before.status)
    .select(BOOKING_COLS)
    .maybeSingle();
  if (error) {
    if (error.code === OVERLAP)
      return conflict(
        "Another approved booking already holds part of this time"
      );
    logger.error("[admin/bookings] decide:", error.message);
    return serverError("Could not save the decision");
  }
  if (!data) return conflict("Someone else changed this booking first");
  await audit({
    actor: { ...guard.admin, role: "admin" },
    action: `booking.${action}`,
    entity: "resource",
    entityId: before.resource_id,
    details: {
      booking_id: id,
      purpose: before.purpose,
      club_id: before.club_id,
      remarks: remarks ?? null,
      changes: { status: { before: before.status, after: status } },
    },
  });
  return ok({ booking: data });
}
