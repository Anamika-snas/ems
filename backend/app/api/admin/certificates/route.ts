/**
 * app/api/admin/certificates/route.ts
 *
 * GET ?q=&status=&club= → {
 *   available, revocation (false before the operations migration),
 *   summary: { issued, drafts, revoked, winners, participation },
 *   byClub: [{ club, issued, revoked }],
 *   certificates: newest 500 matching the filters,
 *   results: events whose winners wait for the admin to verify and publish
 *            (publish goes through /api/admin/events/[id]/review)
 * }
 * PATCH { id, action: "revoke", reason } | { id, action: "restore" }
 * Every certificate's serial is its unique verification id
 * (/certificate/<id> shows it, or "revoked" with the reason).
 */

import { z } from "zod";
import { audit } from "@/lib/audit/log";
import logger from "@/lib/logger";
import { requireAdmin } from "@/lib/auth/require-admin";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { readAll } from "@/lib/supabase/read-all";
import { isMissing } from "@/lib/auth/require-staff";
import {
  badRequest,
  conflict,
  notFound,
  ok,
  serverError,
  validationError,
} from "@/lib/api/response";

type Cert = Record<string, unknown> & {
  id: string;
  status: string;
  kind: string;
  revoked_at?: string | null;
  clubs?: { name?: string } | null;
};

export async function GET(req: Request) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 80);
  const status = url.searchParams.get("status") ?? "all";
  const club = url.searchParams.get("club");

  const { data, error } = await readAll((from, to) =>
    supabaseAdmin
      .from("event_certificates")
      .select("*, events(name, start_datetime), clubs(name)")
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, to)
  );
  if (error) {
    if (isMissing(error.code))
      return ok({ available: false, certificates: [], results: [] });
    logger.error("[admin/certificates]", error.message);
    return serverError("Could not load certificates");
  }
  const all = (data ?? []) as Cert[];
  const revocation = all.length === 0 || "revoked_at" in all[0];

  const byClub = new Map<
    string,
    { club: string; issued: number; revoked: number }
  >();
  for (const c of all) {
    if (c.status !== "published") continue;
    const name = c.clubs?.name ?? "College";
    const v = byClub.get(name) ?? { club: name, issued: 0, revoked: 0 };
    v.issued++;
    if (c.revoked_at) v.revoked++;
    byClub.set(name, v);
  }

  const needle = q.toLowerCase();
  const list = all.filter((c) => {
    if (club && c.club_id !== club) return false;
    if (status === "published" && (c.status !== "published" || c.revoked_at))
      return false;
    if (status === "draft" && c.status !== "draft") return false;
    if (status === "revoked" && !c.revoked_at) return false;
    if (status === "winner" && c.kind !== "winner") return false;
    if (!needle) return true;
    return [c.participant_name, c.roll_no, c.serial, c.participant_email].some(
      (v) => typeof v === "string" && v.toLowerCase().includes(needle)
    );
  });

  // Results waiting for verification, with their declared winners.
  const { data: waiting } = await supabaseAdmin
    .from("events")
    .select(
      "id, name, end_datetime, start_datetime, results_status, clubs(name), event_winners(position, name, roll_no, team_name, prize)"
    )
    .eq("results_status", "submitted")
    .order("end_datetime", { ascending: false })
    .limit(100);

  const published = all.filter((c) => c.status === "published");
  return ok({
    available: true,
    revocation,
    summary: {
      issued: published.filter((c) => !c.revoked_at).length,
      drafts: all.filter((c) => c.status === "draft").length,
      revoked: all.filter((c) => c.revoked_at).length,
      winners: published.filter((c) => c.kind === "winner" && !c.revoked_at)
        .length,
      participation: published.filter(
        (c) => c.kind !== "winner" && !c.revoked_at
      ).length,
    },
    byClub: [...byClub.values()].sort((a, b) => b.issued - a.issued),
    certificates: list
      .slice(0, 500)
      .map((c) => ({ ...c, revoked_by: undefined })),
    results: waiting ?? [],
  });
}

const schema = z.discriminatedUnion("action", [
  z.strictObject({
    id: z.uuid(),
    action: z.literal("revoke"),
    reason: z.string().trim().min(5, "Give a reason (5+ characters)").max(500),
  }),
  z.strictObject({ id: z.uuid(), action: z.literal("restore") }),
]);

export async function PATCH(req: Request) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return validationError(parsed.error.issues);
  const b = parsed.data;

  const { data: cert, error: loadErr } = await supabaseAdmin
    .from("event_certificates")
    .select("*")
    .eq("id", b.id)
    .maybeSingle();
  if (loadErr) return serverError("Could not load the certificate");
  if (!cert) return notFound("Certificate not found");
  if (!("revoked_at" in cert))
    return badRequest(
      "Run the admin operations migration to revoke certificates"
    );
  if (b.action === "revoke" && cert.revoked_at)
    return conflict("Already revoked");
  if (b.action === "restore" && !cert.revoked_at)
    return conflict("Not revoked");

  const values =
    b.action === "revoke"
      ? {
          revoked_at: new Date().toISOString(),
          revoke_reason: b.reason,
          revoked_by: guard.admin.id,
        }
      : { revoked_at: null, revoke_reason: null, revoked_by: null };
  const { error } = await supabaseAdmin
    .from("event_certificates")
    .update(values)
    .eq("id", b.id);
  if (error) {
    logger.error("[admin/certificates] update:", error.message);
    return serverError("Could not save");
  }
  await audit({
    actor: { ...guard.admin, role: "admin" },
    action: `certificate.${b.action}`,
    entity: "certificate",
    entityId: b.id,
    details: {
      serial: cert.serial,
      participant: cert.participant_name,
      event_id: cert.event_id,
      ...(b.action === "revoke"
        ? { reason: b.reason }
        : { previous_reason: cert.revoke_reason }),
    },
  });
  return ok({ id: b.id, ...values, revoked_by: undefined });
}
