"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { CLUB_STATUS_LABEL, CLUB_STATUS_TONE } from "@/lib/admin/governance";
import type { AdminClub } from "@/app/api/admin/clubs/route";
import {
  Alert,
  Loading,
  Pill,
  Section,
  Stats,
  Table,
  num,
  selectCls,
  send,
  useApi,
  when,
} from "./kit";

type Fac = {
  id: string;
  name: string | null;
  email: string;
  is_active: boolean;
  clubs: { id: string; name: string; status: keyof typeof CLUB_STATUS_LABEL }[];
  pending_events: number;
  events_this_semester: number;
  actions_90d: number;
  last_action_at: string | null;
};

/**
 * Faculty coordinators: each faculty account with its clubs and what is
 * waiting there, plus a quick table to assign or reassign every club.
 */
export function FacultyCoordinators() {
  const fac = useApi<{ faculty: Fac[]; unassigned: number }>(
    "/api/admin/faculty"
  );
  const clubs = useApi<{ clubs: AdminClub[] }>("/api/admin/clubs");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const active = useMemo(
    () => (fac.data?.faculty ?? []).filter((f) => f.is_active),
    [fac.data]
  );

  if (fac.error || clubs.error)
    return <Alert>{fac.error ?? clubs.error}</Alert>;
  if (!fac.data || !clubs.data) return <Loading />;

  const assign = async (clubId: string, facultyId: string) => {
    setBusy(clubId);
    setErr(null);
    const r = await send(`/api/admin/clubs/${clubId}`, "PATCH", {
      faculty_coordinator_id: facultyId || null,
    });
    setBusy(null);
    if (!r.ok) return setErr(r.error ?? "Could not assign.");
    void fac.reload();
    void clubs.reload();
  };

  return (
    <div className="flex flex-col gap-8">
      <Stats
        items={[
          { label: "Faculty accounts", value: num(fac.data.faculty.length) },
          {
            label: "Coordinating",
            value: num(fac.data.faculty.filter((f) => f.clubs.length).length),
          },
          {
            label: "Clubs without one",
            value: num(fac.data.unassigned),
            tone: fac.data.unassigned ? "warn" : undefined,
          },
          {
            label: "Events waiting (their clubs)",
            value: num(
              fac.data.faculty.reduce((s, f) => s + f.pending_events, 0)
            ),
          },
        ]}
      />
      {fac.data.faculty.length === 0 && (
        <Alert tone="warn">
          No faculty accounts yet. In System →{" "}
          <Link href="/admin?tab=users" className="underline">
            Accounts
          </Link>
          , change a person&apos;s role to faculty.
        </Alert>
      )}

      <Section title="Coordinators">
        <Table
          head={[
            "Faculty",
            "Clubs",
            "Waiting review",
            "Events this semester",
            "EMS actions (90 days)",
            "Last active",
          ]}
          isEmpty={!fac.data.faculty.length}
        >
          {fac.data.faculty.map((f) => (
            <tr key={f.id}>
              <td>
                <p className="font-medium text-[var(--dz-text)]">
                  {f.name || f.email}
                </p>
                <p className="text-xs text-[var(--dz-muted)]">
                  {f.email}
                  {!f.is_active && (
                    <span className="text-[var(--dz-err)]"> · blocked</span>
                  )}
                </p>
              </td>
              <td className="text-xs">
                {f.clubs.length ? (
                  f.clubs.map((c) => (
                    <span
                      key={c.id}
                      className="mb-1 mr-1 inline-flex items-center gap-1"
                    >
                      {c.name}
                      {c.status !== "active" && (
                        <Pill tone={CLUB_STATUS_TONE[c.status]}>
                          {CLUB_STATUS_LABEL[c.status]}
                        </Pill>
                      )}
                    </span>
                  ))
                ) : (
                  <span className="text-[var(--dz-muted)]">None</span>
                )}
              </td>
              <td
                className={`tabular-nums ${f.pending_events ? "text-[var(--dz-warn)]" : ""}`}
              >
                {f.pending_events}
              </td>
              <td className="tabular-nums">{f.events_this_semester}</td>
              <td className="tabular-nums">{f.actions_90d}</td>
              <td className="text-xs text-[var(--dz-muted)]">
                {f.last_action_at ? when(f.last_action_at) : "—"}
              </td>
            </tr>
          ))}
        </Table>
        <p className="mt-2 text-xs text-[var(--dz-muted)]">
          &ldquo;EMS actions&rdquo; counts what the coordinator did in EMS
          (remarks on reports and similar), from the audit log.
        </p>
      </Section>

      <Section title="Assign clubs">
        {err && <Alert>{err}</Alert>}
        <Table
          head={["Club", "Status", "Coordinator"]}
          isEmpty={!clubs.data.clubs.length}
        >
          {clubs.data.clubs.map((c) => (
            <tr key={c.id}>
              <td className="font-medium text-[var(--dz-text)]">{c.name}</td>
              <td>
                <Pill tone={CLUB_STATUS_TONE[c.status]}>
                  {CLUB_STATUS_LABEL[c.status]}
                </Pill>
              </td>
              <td>
                <select
                  aria-label={`Coordinator for ${c.name}`}
                  value={c.faculty_coordinator_id ?? ""}
                  disabled={busy === c.id || !active.length}
                  onChange={(e) => assign(c.id, e.target.value)}
                  className={`${selectCls} max-w-xs`}
                >
                  <option value="">Not assigned</option>
                  {active.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name || f.email}
                    </option>
                  ))}
                </select>
              </td>
            </tr>
          ))}
        </Table>
      </Section>
    </div>
  );
}
