"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import logger from "@/lib/logger";
import type { Department } from "@/types/api";
import { useSessionState } from "@/lib/session-state";
import { stackLabels } from "@/lib/stack-labels";

type Draft = { id?: string; code: string; name: string; branches: string };
const EMPTY: Draft = { code: "", name: "", branches: "" };

async function call(url: string, init: RequestInit = {}) {
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...init.headers },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const issue = body?.issues?.[0]?.message;
    throw new Error(issue || body?.error || "Request failed");
  }
  return body?.data;
}

/** Admin: the college's departments. Events pick one as the organiser. */
export function ManageDepartments() {
  const [list, setList] = useSessionState<Department[]>(
    "admin:departments",
    []
  );
  const [state, setState] = useSessionState<"loading" | "ready" | "error">(
    "admin:departments:state",
    "loading"
  );
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const d = await call("/api/admin/departments", { cache: "no-store" });
      setList(d.departments);
      setState("ready");
    } catch (e) {
      logger.error("[admin] departments load failed:", e);
      setState((s) => (s === "ready" ? s : "error"));
    }
  }, [setList, setState]);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    if (!draft) return;
    setBusy(true);
    setError(null);
    const body = {
      code: draft.code.trim(),
      name: draft.name.trim(),
      branch_codes: draft.branches
        .split(/[\s,]+/)
        .map((b) => b.trim().toUpperCase())
        .filter(Boolean),
    };
    try {
      await call(
        draft.id
          ? `/api/admin/departments/${draft.id}`
          : "/api/admin/departments",
        {
          method: draft.id ? "PATCH" : "POST",
          body: JSON.stringify(body),
        }
      );
      setDraft(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (d: Department) => {
    setBusy(true);
    setError(null);
    try {
      await call(`/api/admin/departments/${d.id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: !d.is_active }),
      });
      setList((prev) =>
        prev.map((x) => (x.id === d.id ? { ...x, is_active: !x.is_active } : x))
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update.");
    } finally {
      setBusy(false);
    }
  };

  if (state === "loading") {
    return (
      <p className="flex items-center gap-2 text-sm text-[var(--dz-muted)]">
        <Loader2 className="size-4 animate-spin" aria-hidden /> Loading…
      </p>
    );
  }
  if (state === "error") {
    return (
      <p role="alert" className="text-sm text-[var(--dz-err)]">
        Couldn&apos;t load departments. If this is a new setup, run the event
        lifecycle database migration first.
      </p>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="flex justify-end">
        <Button onClick={() => setDraft({ ...EMPTY })} disabled={!!draft}>
          <Plus className="size-4" aria-hidden /> Add department
        </Button>
      </div>

      {draft && (
        <form
          className="grid gap-3 rounded-lg border border-[var(--dz-border)] p-4 sm:grid-cols-[140px_1fr_160px_auto] sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <div>
            <Label htmlFor="dept-code">Code</Label>
            <Input
              id="dept-code"
              value={draft.code}
              onChange={(e) => setDraft({ ...draft, code: e.target.value })}
              placeholder="CSE"
              required
            />
          </div>
          <div>
            <Label htmlFor="dept-name">Name</Label>
            <Input
              id="dept-name"
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              placeholder="Computer Science and Engineering"
              required
            />
          </div>
          <div>
            <Label htmlFor="dept-branches">Roll branch codes</Label>
            <Input
              id="dept-branches"
              value={draft.branches}
              onChange={(e) => setDraft({ ...draft, branches: e.target.value })}
              placeholder="05, 66"
            />
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setDraft(null);
                setError(null);
              }}
              disabled={busy}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Saving…" : "Save"}
            </Button>
          </div>
        </form>
      )}

      {error && (
        <p role="alert" className="text-sm text-[var(--dz-err)]">
          {error}
        </p>
      )}

      <div className="relative overflow-x-auto rounded-lg border border-[var(--dz-border)]">
        <table
          className="w-full text-sm tbl-stack tbl-act"
          style={stackLabels([
            "Code",
            "Name",
            "Roll codes",
            "Events",
            "Status",
            "",
          ])}
        >
          <thead>
            <tr className="border-b border-[var(--dz-border)] text-left text-[var(--dz-muted)]">
              <th className="p-3 font-medium">Code</th>
              <th className="p-3 font-medium">Name</th>
              <th className="p-3 font-medium">Roll codes</th>
              <th className="p-3 font-medium">Events</th>
              <th className="p-3 font-medium">Status</th>
              <th className="p-3 font-medium">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {list.map((d) => (
              <tr
                key={d.id}
                className="border-b border-[var(--dz-border)] last:border-0"
              >
                <td className="p-3 font-medium text-[var(--dz-text)]">
                  {d.code}
                </td>
                <td className="p-3 text-[var(--dz-muted)]">{d.name}</td>
                <td className="p-3 tabular-nums text-[var(--dz-muted)]">
                  {d.branch_codes.join(", ") || "—"}
                </td>
                <td className="p-3 tabular-nums text-[var(--dz-muted)]">
                  {d.events}
                </td>
                <td className="p-3">
                  <span
                    className={
                      d.is_active
                        ? "text-[var(--dz-ok)]"
                        : "text-[var(--dz-faint)]"
                    }
                  >
                    {d.is_active ? "Active" : "Hidden"}
                  </span>
                </td>
                <td className="p-3">
                  <div className="flex justify-end gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Edit ${d.code}`}
                      disabled={busy || !!draft}
                      onClick={() =>
                        setDraft({
                          id: d.id,
                          code: d.code,
                          name: d.name,
                          branches: d.branch_codes.join(", "),
                        })
                      }
                    >
                      <Pencil className="size-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => toggle(d)}
                    >
                      {d.is_active ? "Hide" : "Restore"}
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-[var(--dz-muted)]">
        Hidden departments can&apos;t be picked for new events. Nothing is
        deleted. Roll codes are the two digits in a roll number (24R21A
        <strong>05</strong>01 → 05).
      </p>
    </div>
  );
}
