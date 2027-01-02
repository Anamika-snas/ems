"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Ban, Loader2, Search, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import logger from "@/lib/logger";
import type { AdminUserRow } from "@/types/api";
import { useSessionState } from "@/lib/session-state";
import { stackLabels } from "@/lib/stack-labels";

const ROLE_LABEL: Record<string, string> = {
  user: "Student",
  student: "Student",
  club: "Club",
  faculty: "Faculty",
  admin: "Admin",
};

// Roles the admin can switch an account to here. Club accounts are made
// from the Clubs tab so they always get a club row.
const ROLE_CHOICES = ["user", "faculty", "admin"] as const;

/** Admin: every account; block/unblock sign-in and change roles. */
export function ManageUsers() {
  const [users, setUsers] = useSessionState<AdminUserRow[]>("admin:users", []);
  const [me, setMe] = useSessionState<string | null>("admin:users:me", null);
  const [status, setStatus] = useSessionState<"loading" | "ready" | "error">(
    "admin:users:status",
    "loading"
  );
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/users", { cache: "no-store" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error || "Could not load accounts");
      setUsers(body.data.users);
      setMe(body.data.me);
      setStatus("ready");
    } catch (e) {
      logger.error("[admin] users load failed:", e);
      setStatus((s) => (s === "ready" ? s : "error"));
    }
  }, [setMe, setStatus, setUsers]);

  useEffect(() => {
    // Loads once on mount; state is set after the fetch.

    void load();
  }, [load]);

  const patch = async (
    user: AdminUserRow,
    change: { is_active?: boolean; role?: string }
  ) => {
    setBusyId(user.id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(change),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body?.error || "Could not update the account.");
        return;
      }
      setUsers((prev) =>
        prev.map((u) => (u.id === user.id ? { ...u, ...change } : u))
      );
    } finally {
      setBusyId(null);
    }
  };

  const toggleBlock = (user: AdminUserRow) => {
    const block = user.is_active;
    if (
      block &&
      !window.confirm(
        `Block ${user.email}? They are signed out within a minute and can't sign in until you unblock them.`
      )
    )
      return;
    void patch(user, { is_active: !block });
  };

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.email.toLowerCase().includes(q) ||
        (u.full_name ?? "").toLowerCase().includes(q) ||
        (ROLE_LABEL[u.role] ?? u.role).toLowerCase().includes(q)
    );
  }, [users, query]);

  if (status === "loading") {
    return (
      <p className="flex items-center gap-2 text-sm text-[var(--dz-muted)]">
        <Loader2 className="size-4 animate-spin" aria-hidden /> Loading
        accounts…
      </p>
    );
  }
  if (status === "error") {
    return (
      <p role="alert" className="text-sm text-[var(--dz-err)]">
        Could not load accounts.{" "}
        <button type="button" className="underline" onClick={() => load()}>
          Try again
        </button>
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="relative max-w-sm">
        <Search
          className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-[var(--dz-faint)]"
          aria-hidden
        />
        <Input
          type="search"
          placeholder="Search name, email or role"
          aria-label="Search accounts"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="pl-8"
        />
      </div>

      {error && (
        <p role="alert" className="text-sm text-[var(--dz-err)]">
          {error}
        </p>
      )}

      <div className="relative overflow-x-auto rounded-xl border border-[var(--dz-border)]">
        <table
          className="w-full text-sm tbl-stack tbl-act"
          style={stackLabels(["Name", "Email", "Role", "Sign-in", ""])}
        >
          <thead>
            <tr className="border-b border-[var(--dz-border)] text-left text-[var(--dz-muted)]">
              <th className="p-3 font-medium">Name</th>
              <th className="p-3 font-medium">Email</th>
              <th className="p-3 font-medium">Role</th>
              <th className="p-3 font-medium">Sign-in</th>
              <th className="p-3 font-medium">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && (
              <tr>
                <td
                  colSpan={5}
                  className="p-6 text-center text-[var(--dz-muted)]"
                >
                  No accounts match.
                </td>
              </tr>
            )}
            {shown.map((u) => {
              const self = u.id === me;
              const busy = busyId === u.id;
              return (
                <tr
                  key={u.id}
                  aria-busy={busy}
                  className="border-b border-[var(--dz-border)] last:border-0"
                >
                  <td className="p-3 text-[var(--dz-text)]">
                    {u.full_name || "—"}
                    {self && (
                      <span className="ml-1.5 text-xs text-[var(--dz-muted)]">
                        (you)
                      </span>
                    )}
                  </td>
                  <td className="p-3 text-[var(--dz-muted)]">{u.email}</td>
                  <td className="p-3">
                    {u.role === "club" || self ? (
                      <span className="text-[var(--dz-text)]">
                        {ROLE_LABEL[u.role] ?? u.role}
                      </span>
                    ) : (
                      <select
                        aria-label={`Role for ${u.email}`}
                        value={u.role === "student" ? "user" : u.role}
                        disabled={busy}
                        onChange={(e) => {
                          const role = e.target.value;
                          if (
                            role === "admin" &&
                            !window.confirm(
                              `Make ${u.email} an admin? They get full control, same as you.`
                            )
                          )
                            return;
                          void patch(u, { role });
                        }}
                        className="h-8 rounded-md border border-[var(--dz-border-strong)] bg-transparent px-2 text-[var(--dz-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dz-accent)]"
                      >
                        {ROLE_CHOICES.map((r) => (
                          <option
                            key={r}
                            value={r}
                            className="bg-[var(--dz-surface-1)]"
                          >
                            {ROLE_LABEL[r]}
                          </option>
                        ))}
                      </select>
                    )}
                  </td>
                  <td className="p-3">
                    {u.is_active ? (
                      <span className="text-[var(--dz-ok)]">Allowed</span>
                    ) : (
                      <span className="text-[var(--dz-err)]">Blocked</span>
                    )}
                  </td>
                  <td className="p-3 text-right">
                    {!self && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => toggleBlock(u)}
                        className={u.is_active ? "text-[var(--dz-err)]" : ""}
                      >
                        {u.is_active ? (
                          <Ban className="size-3.5" aria-hidden />
                        ) : (
                          <ShieldCheck className="size-3.5" aria-hidden />
                        )}
                        {u.is_active ? "Block" : "Unblock"}
                        <span className="sr-only"> {u.email}</span>
                      </Button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-[var(--dz-faint)]">
        Club logins are added and removed from the Clubs tab. Blocking a club
        owner here blocks only the login; the club stays listed.
      </p>
    </div>
  );
}
