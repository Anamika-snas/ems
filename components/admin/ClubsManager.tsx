"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ExternalLink, Search, Settings2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  CLUB_STATUSES,
  CLUB_STATUS_LABEL,
  CLUB_STATUS_NEEDS_REASON,
  CLUB_STATUS_TONE,
  type ClubStatus,
} from "@/lib/admin/governance";
import { SafeImg } from "@/components/student/SafeImg";
import { clubLogo } from "@/components/discover/types";
import { CLUB_CATEGORIES } from "@/lib/clubs/page-settings";
import type { AdminClub } from "@/types/api";
import { AddClubForm } from "./AddClubForm";
import {
  asModal,
  Alert,
  Field,
  Loading,
  Pill,
  Table,
  inputCls,
  num,
  selectCls,
  send,
  useApi,
  when,
} from "./kit";

type Faculty = {
  id: string;
  name: string | null;
  email: string;
  is_active: boolean;
};

/**
 * All clubs: status, coordinator, leads and numbers for every club, with
 * one "Manage" panel per club for profile, status (with reason) and the
 * faculty coordinator. Members are managed in Membership.
 */
export function ClubsManager() {
  const clubs = useApi<{ clubs: AdminClub[] }>("/api/admin/clubs");
  const faculty = useApi<{ faculty: Faculty[] }>("/api/admin/faculty");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<"all" | ClubStatus>("all");
  const [open, setOpen] = useState<AdminClub | null>(null);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (clubs.data?.clubs ?? []).filter(
      (c) =>
        (status === "all" || c.status === status) &&
        (!needle ||
          [c.name, c.email, c.category, c.faculty_coordinator, c.president]
            .filter(Boolean)
            .some((v) => String(v).toLowerCase().includes(needle)))
    );
  }, [clubs.data, q, status]);

  const counts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const c of clubs.data?.clubs ?? [])
      m[c.status] = (m[c.status] ?? 0) + 1;
    return m;
  }, [clubs.data]);

  if (clubs.error) return <Alert>{clubs.error}</Alert>;
  if (!clubs.data) return <Loading />;

  return (
    <div className="flex flex-col gap-5">
      <AddClubForm onCreated={clubs.reload} />

      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-[min(14rem,100%)] flex-1 sm:max-w-xs">
          <span className="sr-only">Search clubs</span>
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-[var(--dz-muted)]"
            aria-hidden
          />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Name, category, coordinator"
            className={`${inputCls} pl-8`}
          />
        </label>
        <div role="group" aria-label="Status" className="flex flex-wrap gap-1">
          {(["all", ...CLUB_STATUSES] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={status === s}
              onClick={() => setStatus(s)}
              className={`h-8 rounded-md px-2.5 text-xs ${
                status === s
                  ? "bg-[var(--dz-surface-3)] text-[var(--dz-text)]"
                  : "text-[var(--dz-muted)] hover:bg-[var(--dz-surface-1)]"
              }`}
            >
              {s === "all" ? "All" : CLUB_STATUS_LABEL[s]}
              <span className="ml-1 tabular-nums">
                {s === "all" ? clubs.data!.clubs.length : (counts[s] ?? 0)}
              </span>
            </button>
          ))}
        </div>
      </div>

      <Table
        head={[
          "Club",
          "Coordinator",
          "President & leads",
          "Members",
          "Events",
          "Status",
          "",
        ]}
        isEmpty={!list.length}
        empty="No clubs match."
      >
        {list.map((c) => (
          <tr key={c.id}>
            <td>
              <div className="flex items-center gap-3">
                <SafeImg
                  src={c.avatar_url || clubLogo(c.name ?? "")}
                  alt=""
                  className="size-8 shrink-0 rounded-md object-cover"
                  fallback={
                    <span className="grid size-8 shrink-0 place-items-center rounded-md bg-[var(--dz-surface-2)] text-xs font-semibold text-[var(--dz-muted)]">
                      {(c.name ?? "?").slice(0, 2).toUpperCase()}
                    </span>
                  }
                />
                <div className="min-w-0">
                  <p className="font-medium text-[var(--dz-text)]">
                    {c.name || "Unnamed club"}
                  </p>
                  <p className="text-xs text-[var(--dz-muted)]">
                    {[
                      c.category || "No category",
                      c.established && `Est. ${c.established}`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
              </div>
            </td>
            <td className="text-[var(--dz-muted)]">
              {c.faculty?.name || c.faculty_coordinator || (
                <span className="text-[var(--dz-warn)]">Not assigned</span>
              )}
            </td>
            <td className="text-xs text-[var(--dz-muted)]">
              {c.leads.length
                ? c.leads.map((l) => (
                    <span key={l.email} className="block">
                      {l.name || l.email}
                      {l.role === "president" ? " (president)" : ""}
                    </span>
                  ))
                : c.president || "—"}
            </td>
            <td className="tabular-nums">{num(c.members)}</td>
            <td className="tabular-nums">
              {num(c.events_done)}
              <span className="text-xs text-[var(--dz-muted)]">
                {" "}
                / {num(c.events)}
              </span>
            </td>
            <td>
              <Pill tone={CLUB_STATUS_TONE[c.status]}>
                {CLUB_STATUS_LABEL[c.status]}
              </Pill>
              {c.status_reason && c.status !== "active" && (
                <p className="mt-1 max-w-48 text-xs text-[var(--dz-muted)]">
                  {c.status_reason}
                </p>
              )}
            </td>
            <td className="text-right">
              <Button size="sm" variant="outline" onClick={() => setOpen(c)}>
                <Settings2 className="size-4" aria-hidden />
                Manage
              </Button>
            </td>
          </tr>
        ))}
      </Table>
      <p className="text-xs text-[var(--dz-muted)]">
        Events: held / all. Only active clubs are public and can sign in.
      </p>

      {open && (
        <ManagePanel
          club={open}
          faculty={faculty.data?.faculty ?? []}
          onClose={() => setOpen(null)}
          onSaved={() => {
            setOpen(null);
            void clubs.reload();
          }}
        />
      )}
    </div>
  );
}

function ManagePanel({
  club,
  faculty,
  onClose,
  onSaved,
}: {
  club: AdminClub;
  faculty: Faculty[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [p, setP] = useState({
    name: club.name ?? "",
    about: club.about ?? "",
    avatar_url: club.avatar_url ?? "",
    cover_url: club.cover_url ?? "",
    category: club.category ?? "",
    established: club.established ?? "",
    president: club.president ?? "",
  });
  const [status, setStatus] = useState<ClubStatus>(club.status);
  const [reason, setReason] = useState("");
  const [fac, setFac] = useState(club.faculty_coordinator_id ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const save = async () => {
    setBusy(true);
    setErr(null);
    const body: Record<string, unknown> = { profile: p };
    if (status !== club.status) {
      body.status = status;
      if (reason.trim()) body.reason = reason.trim();
    }
    if ((fac || null) !== (club.faculty_coordinator_id ?? null))
      body.faculty_coordinator_id = fac || null;
    const r = await send(`/api/admin/clubs/${club.id}`, "PATCH", body);
    setBusy(false);
    if (!r.ok) return setErr(r.error ?? "Could not save.");
    onSaved();
  };

  const needsReason =
    status !== club.status && CLUB_STATUS_NEEDS_REASON.includes(status);

  return (
    <dialog
      ref={asModal}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      aria-label={`Manage ${club.name}`}
      className="fixed inset-0 m-0 flex size-full max-h-none max-w-none justify-end bg-black/50 text-[var(--dz-text)]"
      onClick={onClose}
    >
      <div
        className="h-full w-full max-w-xl overflow-y-auto border-l border-[var(--dz-border)] bg-[var(--dz-bg)] p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-[var(--dz-text)]">
              {club.name}
            </h2>
            <p className="text-xs text-[var(--dz-muted)]">
              Login {club.owner?.email ?? club.email ?? "—"} · added{" "}
              {when(club.created_at)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-md p-1 max-md:-mr-2 max-md:-mt-2 max-md:p-3 text-[var(--dz-muted)] hover:bg-[var(--dz-surface-1)]"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="mb-6 flex flex-wrap gap-2 text-xs">
          <Link
            href={`/clubs/${encodeURIComponent(club.name ?? "")}`}
            target="_blank"
            className="inline-flex items-center gap-1 rounded-md border border-[var(--dz-border)] px-2 py-1 text-[var(--dz-muted)] hover:text-[var(--dz-text)]"
          >
            <ExternalLink className="size-3.5" aria-hidden /> Club page
          </Link>
          <Link
            href={`/admin?tab=membership&club=${club.id}`}
            className="rounded-md border border-[var(--dz-border)] px-2 py-1 text-[var(--dz-muted)] hover:text-[var(--dz-text)]"
          >
            Members ({club.members})
          </Link>
          <Link
            href={`/admin?tab=performance&club=${club.id}`}
            className="rounded-md border border-[var(--dz-border)] px-2 py-1 text-[var(--dz-muted)] hover:text-[var(--dz-text)]"
          >
            Performance
          </Link>
          <Link
            href={`/admin?tab=budget&club=${club.id}`}
            className="rounded-md border border-[var(--dz-border)] px-2 py-1 text-[var(--dz-muted)] hover:text-[var(--dz-text)]"
          >
            Budget
          </Link>
        </div>

        <h3 className="mb-2 text-sm font-semibold text-[var(--dz-text)]">
          Status
        </h3>
        <div className="mb-6 grid gap-3">
          <Field label="Status">
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as ClubStatus)}
              className={selectCls}
            >
              {CLUB_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {CLUB_STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </Field>
          {status !== club.status && (
            <Field
              label={
                needsReason
                  ? "Reason (required, kept in the audit log)"
                  : "Reason (optional)"
              }
            >
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={2}
                maxLength={500}
                className={`${inputCls} h-auto py-2`}
              />
            </Field>
          )}
          {status !== "active" && club.status === "active" && (
            <p className="text-xs text-[var(--dz-warn)]">
              The club page goes hidden and the club login is blocked until it
              is active again. Nothing is deleted.
            </p>
          )}
        </div>

        <h3 className="mb-2 text-sm font-semibold text-[var(--dz-text)]">
          Faculty coordinator
        </h3>
        <div className="mb-6">
          <Field
            label="Faculty account"
            hint={
              faculty.length
                ? "They can view this club's events, numbers and reports."
                : "No faculty accounts yet. Make one in System → Accounts."
            }
          >
            <select
              value={fac}
              onChange={(e) => setFac(e.target.value)}
              className={selectCls}
            >
              <option value="">Not assigned</option>
              {faculty.map((f) => (
                <option key={f.id} value={f.id} disabled={!f.is_active}>
                  {f.name || f.email}
                  {f.is_active ? "" : " (blocked)"}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <h3 className="mb-2 text-sm font-semibold text-[var(--dz-text)]">
          Profile
        </h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Club name" className="sm:col-span-2">
            <input
              value={p.name}
              onChange={(e) => setP({ ...p, name: e.target.value })}
              maxLength={80}
              className={inputCls}
            />
          </Field>
          <Field label="Category">
            <select
              value={p.category}
              onChange={(e) => setP({ ...p, category: e.target.value })}
              className={selectCls}
            >
              <option value="">Not set</option>
              {CLUB_CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
          <Field label="Established (year)">
            <input
              value={p.established}
              onChange={(e) => setP({ ...p, established: e.target.value })}
              inputMode="numeric"
              maxLength={4}
              className={inputCls}
            />
          </Field>
          <Field
            label="President (shown on the club page)"
            className="sm:col-span-2"
            hint="Members named president in Membership are listed too."
          >
            <input
              value={p.president}
              onChange={(e) => setP({ ...p, president: e.target.value })}
              maxLength={80}
              className={inputCls}
            />
          </Field>
          <Field label="Logo URL (https)" className="sm:col-span-2">
            <input
              value={p.avatar_url}
              onChange={(e) => setP({ ...p, avatar_url: e.target.value })}
              className={inputCls}
            />
          </Field>
          <Field label="Cover image URL (https)" className="sm:col-span-2">
            <input
              value={p.cover_url}
              onChange={(e) => setP({ ...p, cover_url: e.target.value })}
              className={inputCls}
            />
          </Field>
          <Field label="Description" className="sm:col-span-2">
            <textarea
              value={p.about}
              onChange={(e) => setP({ ...p, about: e.target.value })}
              rows={4}
              maxLength={500}
              className={`${inputCls} h-auto py-2`}
            />
          </Field>
        </div>

        {err && (
          <div className="mt-4">
            <Alert>{err}</Alert>
          </div>
        )}
        <div className="mt-6 flex gap-2">
          <Button
            onClick={save}
            disabled={busy || (needsReason && !reason.trim())}
          >
            {busy ? "Saving…" : "Save changes"}
          </Button>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
        </div>
      </div>
    </dialog>
  );
}
