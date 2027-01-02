"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AuditRow } from "@/types/api";
import { Alert, Loading, inputCls, selectCls, when } from "./kit";
import { useSessionState } from "@/lib/session-state";
import { stackLabels } from "@/lib/stack-labels";

type Change = { before: unknown; after: unknown };

const show = (v: unknown) =>
  v === null || v === undefined || v === ""
    ? "—"
    : typeof v === "object"
      ? JSON.stringify(v)
      : String(v);

/** Everything except the before/after changes, as "key: value" text. */
function detailText(d: Record<string, unknown>) {
  return Object.entries(d ?? {})
    .filter(
      ([k, v]) => k !== "changes" && v !== null && v !== undefined && v !== ""
    )
    .map(([k, v]) => `${k.replace(/_/g, " ")}: ${show(v)}`)
    .join(" · ");
}

const ENTITIES = [
  "event",
  "club",
  "resource",
  "certificate",
  "announcement",
  "user",
  "department",
  "category",
];

/**
 * Admin: who did what and when, with old → new values for changes.
 * Filters run on the server; "Load older" pages back 500 at a time.
 * Read only: the database refuses edits and deletes of log entries.
 */
export function AuditLog() {
  const [rows, setRows] = useSessionState<AuditRow[] | null>(
    "admin:audit",
    null
  );
  const [error, setError] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useSessionState("admin:audit:filter", {
    entity: "",
    action: "",
    actor: "",
    from: "",
    to: "",
  });
  const [q, setQ] = useState("");

  const url = (before?: string) => {
    const p = new URLSearchParams();
    if (f.entity) p.set("entity", f.entity);
    if (f.action) p.set("action", f.action);
    if (f.actor) p.set("actor", f.actor);
    if (f.from) p.set("from", `${f.from}T00:00:00+05:30`);
    if (f.to) p.set("to", `${f.to}T23:59:59+05:30`);
    if (before) p.set("before", before);
    return `/api/admin/audit?${p}`;
  };

  const load = async (before?: string) => {
    setBusy(true);
    try {
      const r = await fetch(url(before), { cache: "no-store" });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j?.error ?? "Couldn't load the audit log.");
      const got: AuditRow[] = j.data.entries;
      setRows((xs) => (before ? [...(xs ?? []), ...got] : got));
      setMore(got.length === 500);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(() => void load(), 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f]);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return rows ?? [];
    return (rows ?? []).filter((r) =>
      [r.actor_email, r.action, r.entity_id, JSON.stringify(r.details)].some(
        (v) => v?.toLowerCase().includes(s)
      )
    );
  }, [rows, q]);

  const csv = () => {
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = [
      [
        "When",
        "Who",
        "Role",
        "Action",
        "Entity",
        "Entity id",
        "Changes",
        "Details",
      ],
      ...shown.map((r) => [
        when(r.created_at),
        r.actor_email,
        r.actor_role,
        r.action,
        r.entity,
        r.entity_id,
        Object.entries((r.details?.changes as Record<string, Change>) ?? {})
          .map(([k, c]) => `${k}: ${show(c.before)} → ${show(c.after)}`)
          .join("; "),
        detailText(r.details),
      ]),
    ];
    const blob = new Blob(
      [`\uFEFF${lines.map((l) => l.map(esc).join(",")).join("\r\n")}`],
      { type: "text/csv" }
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "ems-audit-log.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="grid gap-4">
      <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-4">
        <label className="relative sm:col-span-3 lg:col-span-2">
          <span className="sr-only">Search loaded entries</span>
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-[var(--dz-faint)]"
            aria-hidden
          />
          <input
            type="search"
            placeholder="Search names, values…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className={`${inputCls} pl-8`}
          />
        </label>
        <select
          aria-label="What changed"
          value={f.entity}
          onChange={(e) => setF({ ...f, entity: e.target.value })}
          className={selectCls}
        >
          <option value="">Everything</option>
          {ENTITIES.map((e) => (
            <option key={e}>{e}</option>
          ))}
        </select>
        <input
          aria-label="Action starts with"
          placeholder="Action, e.g. budget"
          value={f.action}
          onChange={(e) => setF({ ...f, action: e.target.value })}
          className={inputCls}
        />
        <input
          aria-label="Who (email)"
          placeholder="Who (email)"
          value={f.actor}
          onChange={(e) => setF({ ...f, actor: e.target.value })}
          className={inputCls}
        />
        <div className="flex min-w-0 gap-1 max-[400px]:flex-col max-[400px]:gap-2 sm:col-span-2">
          <input
            type="date"
            aria-label="From"
            value={f.from}
            onChange={(e) => setF({ ...f, from: e.target.value })}
            className={inputCls}
          />
          <input
            type="date"
            aria-label="To"
            value={f.to}
            onChange={(e) => setF({ ...f, to: e.target.value })}
            className={inputCls}
          />
        </div>
      </div>
      <div className="flex items-center gap-3 text-sm text-[var(--dz-muted)]">
        <span>{shown.length} entries</span>
        <Button
          size="sm"
          variant="outline"
          onClick={csv}
          disabled={!shown.length}
          className="ml-auto"
        >
          <Download className="size-4" aria-hidden /> CSV
        </Button>
      </div>

      {error && <Alert>{error}</Alert>}
      {!rows ? (
        <Loading />
      ) : (
        <div className="relative overflow-x-auto rounded-lg border border-[var(--dz-border)]">
          <table
            className="w-full min-w-[760px] text-sm tbl-stack"
            style={stackLabels(["When", "Who", "Action", "Change"])}
          >
            <thead>
              <tr className="border-b border-[var(--dz-border)] text-left text-xs text-[var(--dz-muted)]">
                <th className="p-3 font-medium">When</th>
                <th className="p-3 font-medium">Who</th>
                <th className="p-3 font-medium">Action</th>
                <th className="p-3 font-medium">Change</th>
              </tr>
            </thead>
            <tbody>
              {shown.length === 0 && (
                <tr>
                  <td
                    colSpan={4}
                    className="p-6 text-center text-[var(--dz-muted)]"
                  >
                    Nothing logged for these filters.
                  </td>
                </tr>
              )}
              {shown.map((r) => {
                const changes =
                  (r.details?.changes as Record<string, Change>) ?? {};
                return (
                  <tr
                    key={r.id}
                    className="border-b border-[var(--dz-border)] align-top last:border-0"
                  >
                    <td className="whitespace-nowrap p-3 text-xs text-[var(--dz-muted)]">
                      {when(r.created_at)}
                    </td>
                    <td className="max-w-[200px] p-3">
                      <div className="truncate">{r.actor_email ?? "—"}</div>
                      <div className="text-xs text-[var(--dz-faint)]">
                        {r.actor_role}
                      </div>
                    </td>
                    <td className="p-3">
                      <span className="font-mono text-xs">{r.action}</span>
                      <span className="block text-xs text-[var(--dz-faint)]">
                        {r.entity}
                      </span>
                    </td>
                    <td className="max-w-[420px] break-words p-3 text-xs">
                      {Object.keys(changes).length > 0 && (
                        <ul className="mb-1 space-y-0.5">
                          {Object.entries(changes).map(([k, c]) => (
                            <li key={k}>
                              <span className="text-[var(--dz-muted)]">
                                {k.replace(/_/g, " ")}:{" "}
                              </span>
                              <span className="text-[var(--dz-err)] line-through decoration-1">
                                {show(c.before)}
                              </span>
                              {" → "}
                              <span className="text-[var(--dz-ok)]">
                                {show(c.after)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                      <span className="text-[var(--dz-muted)]">
                        {detailText(r.details) ||
                          (Object.keys(changes).length ? "" : "—")}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {more && (
        <Button
          variant="outline"
          className="w-fit"
          disabled={busy}
          onClick={() => load(rows?.at(-1)?.created_at)}
        >
          {busy ? "Loading…" : "Load older"}
        </Button>
      )}
      <p className="text-xs text-[var(--dz-muted)]">
        The log can&apos;t be edited or deleted by anyone using EMS.
      </p>
    </div>
  );
}
