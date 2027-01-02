"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { AdminStudent } from "@/types/api";
import { BRANCH_OPTIONS } from "@/lib/college/roll";
import { useSessionState } from "@/lib/session-state";
import { stackLabels } from "@/lib/stack-labels";

const PAGE = 100;

/** Admin: every student account with college details; block / unblock. */
export function AdminStudents() {
  const [list, setList] = useSessionState<AdminStudent[] | null>(
    "admin:students",
    null
  );
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [branch, setBranch] = useState("");
  const [year, setYear] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [shownCount, setShownCount] = useState(PAGE);

  const load = useCallback(async () => {
    const r = await fetch("/api/admin/students", { cache: "no-store" });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) setError(j?.error ?? "Couldn't load students.");
    else setList(j.data.students);
  }, [setList]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (list ?? []).filter(
      (u) =>
        (!branch || u.branch === branch) &&
        (!year || String(u.year_of_study) === year) &&
        (!s ||
          [u.name, u.email, u.roll_no, u.phone]
            .filter(Boolean)
            .some((v) => v!.toLowerCase().includes(s)))
    );
  }, [list, q, branch, year]);

  const toggle = async (u: AdminStudent) => {
    if (
      u.is_active &&
      !window.confirm(`Block ${u.name}? They won't be able to sign in.`)
    )
      return;
    setBusy(u.id);
    setError(null);
    try {
      const r = await fetch(`/api/admin/users/${u.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: !u.is_active }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j?.error ?? "Couldn't update.");
      setList((l) =>
        (l ?? []).map((x) =>
          x.id === u.id ? { ...x, is_active: !x.is_active } : x
        )
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't update.");
    } finally {
      setBusy(null);
    }
  };

  if (!list && !error)
    return (
      <p className="flex items-center gap-2 text-sm text-[var(--dz-muted)]">
        <Loader2 className="size-4 animate-spin" aria-hidden /> Loading…
      </p>
    );

  const sel =
    "h-9 rounded-md border border-[var(--dz-border)] bg-[var(--dz-surface-1)] px-2 text-sm text-[var(--dz-text)]";

  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-xs">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-[var(--dz-faint)]"
            aria-hidden
          />
          <Input
            type="search"
            placeholder="Name, email, roll no, phone"
            aria-label="Search students"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="pl-8"
          />
        </div>
        <select
          aria-label="Branch"
          value={branch}
          onChange={(e) => setBranch(e.target.value)}
          className={sel}
        >
          <option value="">All branches</option>
          {BRANCH_OPTIONS.map((b) => (
            <option key={b}>{b}</option>
          ))}
        </select>
        <select
          aria-label="Year"
          value={year}
          onChange={(e) => setYear(e.target.value)}
          className={sel}
        >
          <option value="">All years</option>
          {[1, 2, 3, 4].map((y) => (
            <option key={y} value={y}>
              Year {y}
            </option>
          ))}
        </select>
        <span className="ml-auto text-sm text-[var(--dz-muted)]">
          {shown.length} student{shown.length === 1 ? "" : "s"}
        </span>
      </div>
      {error && (
        <p role="alert" className="text-sm text-[var(--dz-err)]">
          {error}
        </p>
      )}
      <div className="relative overflow-x-auto rounded-lg border border-[var(--dz-border)]">
        <table
          className="w-full min-w-[760px] text-sm tbl-stack tbl-act"
          style={stackLabels([
            "Student",
            "Roll no",
            "Branch · Year · Sec",
            "Phone",
            "Registrations",
            "Status",
            "",
          ])}
        >
          <thead>
            <tr className="border-b border-[var(--dz-border)] text-left text-[var(--dz-muted)]">
              <th className="p-3 font-medium">Student</th>
              <th className="p-3 font-medium">Roll no</th>
              <th className="p-3 font-medium">Branch · Year · Sec</th>
              <th className="p-3 font-medium">Phone</th>
              <th className="p-3 font-medium">Registrations</th>
              <th className="p-3 font-medium">Status</th>
              <th className="p-3">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && (
              <tr>
                <td
                  colSpan={7}
                  className="p-6 text-center text-[var(--dz-muted)]"
                >
                  No students match.
                </td>
              </tr>
            )}
            {shown.slice(0, shownCount).map((u) => (
              <tr
                key={u.id}
                className="border-b border-[var(--dz-border)] last:border-0"
              >
                <td className="max-w-[240px] p-3">
                  <div className="truncate font-medium text-[var(--dz-text)]">
                    {u.name}
                  </div>
                  <div className="truncate text-xs text-[var(--dz-faint)]">
                    {u.email}
                  </div>
                </td>
                <td className="p-3 font-mono text-xs">{u.roll_no ?? "—"}</td>
                <td className="p-3 text-[var(--dz-muted)]">
                  {[
                    u.branch,
                    u.year_of_study && `Y${u.year_of_study}`,
                    u.section && `Sec ${u.section}`,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "—"}
                </td>
                <td className="p-3 text-[var(--dz-muted)]">{u.phone ?? "—"}</td>
                <td className="p-3 tabular-nums">{u.registrations}</td>
                <td className="p-3">
                  <span
                    className={
                      u.is_active
                        ? "text-[var(--dz-ok)]"
                        : "text-[var(--dz-err)]"
                    }
                  >
                    {u.is_active ? "Active" : "Blocked"}
                  </span>
                </td>
                <td className="p-3 text-right">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy === u.id}
                    onClick={() => toggle(u)}
                  >
                    {u.is_active ? "Block" : "Unblock"}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {shown.length > shownCount && (
        <Button
          variant="outline"
          className="justify-self-center"
          onClick={() => setShownCount((n) => n + PAGE)}
        >
          Show more
        </Button>
      )}
    </div>
  );
}
