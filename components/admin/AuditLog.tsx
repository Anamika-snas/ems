"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import type { AuditRow } from "@/app/api/admin/audit/route";

function detailText(d: Record<string, unknown>) {
  return Object.entries(d ?? {})
    .filter(([, v]) => v !== null && v !== undefined && v !== "")
    .map(
      ([k, v]) =>
        `${k}: ${typeof v === "object" ? JSON.stringify(v) : String(v)}`
    )
    .join(" · ");
}

/** Admin: who did what and when (latest 500 actions). Read-only. */
export function AuditLog() {
  const [list, setList] = useState<AuditRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [entity, setEntity] = useState("");

  useEffect(() => {
    fetch("/api/admin/audit", { cache: "no-store" })
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j?.error ?? "Couldn't load the audit log.");
        setList(j.data.entries);
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  const entities = useMemo(
    () => [...new Set((list ?? []).map((r) => r.entity))].sort(),
    [list]
  );
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (list ?? []).filter(
      (r) =>
        (!entity || r.entity === entity) &&
        (!s ||
          [r.actor_email, r.action, r.entity_id, detailText(r.details)]
            .filter(Boolean)
            .some((v) => v!.toLowerCase().includes(s)))
    );
  }, [list, q, entity]);

  if (error)
    return (
      <p role="alert" className="text-sm text-[var(--dz-err)]">
        {error}
      </p>
    );
  if (!list)
    return (
      <p className="flex items-center gap-2 text-sm text-[var(--dz-muted)]">
        <Loader2 className="size-4 animate-spin" aria-hidden /> Loading…
      </p>
    );

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-xs">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-[var(--dz-faint)]"
            aria-hidden
          />
          <Input
            type="search"
            placeholder="Who, action, details"
            aria-label="Search the audit log"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="pl-8"
          />
        </div>
        <select
          aria-label="What changed"
          value={entity}
          onChange={(e) => setEntity(e.target.value)}
          className="h-9 rounded-md border border-[var(--dz-border)] bg-[var(--dz-surface-1)] px-2 text-sm text-[var(--dz-text)]"
        >
          <option value="">Everything</option>
          {entities.map((e) => (
            <option key={e}>{e}</option>
          ))}
        </select>
        <span className="ml-auto text-sm text-[var(--dz-muted)]">
          {shown.length} entries
        </span>
      </div>
      <div className="overflow-x-auto rounded-lg border border-[var(--dz-border)]">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-b border-[var(--dz-border)] text-left text-[var(--dz-muted)]">
              <th className="p-3 font-medium">When</th>
              <th className="p-3 font-medium">Who</th>
              <th className="p-3 font-medium">Action</th>
              <th className="p-3 font-medium">Details</th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && (
              <tr>
                <td
                  colSpan={4}
                  className="p-6 text-center text-[var(--dz-muted)]"
                >
                  Nothing logged yet.
                </td>
              </tr>
            )}
            {shown.map((r) => (
              <tr
                key={r.id}
                className="border-b border-[var(--dz-border)] align-top last:border-0"
              >
                <td className="whitespace-nowrap p-3 text-[var(--dz-muted)]">
                  {new Date(r.created_at).toLocaleString("en-IN", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </td>
                <td className="max-w-[200px] p-3">
                  <div className="truncate">{r.actor_email ?? "—"}</div>
                  <div className="text-xs text-[var(--dz-faint)]">
                    {r.actor_role}
                  </div>
                </td>
                <td className="p-3 font-mono text-xs">{r.action}</td>
                <td className="max-w-[360px] break-words p-3 text-xs text-[var(--dz-muted)]">
                  {detailText(r.details) || "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
