"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Ban, Loader2, Search, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import logger from "@/lib/logger";
import type { AdminUserRow } from "@/app/api/admin/users/route";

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
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [me, setMe] = useState<string | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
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
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    // Loads once on mount; state is set after the fetch.
    // eslint-disable-next-line react-hooks/set-state-in-effect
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
      <p className="flex items-center gap-2 text-sm text-zinc-400">
        <Loader2 className="size-4 animate-spin" aria-hidden /> Loading
        accounts…
      </p>
    );
  }
  if (status === "error") {
    return (
      <p role="alert" className="text-sm text-red-400">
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
          className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-zinc-500"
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
        <p role="alert" className="text-sm text-red-400">
          {error}
        </p>
      )}

      <div className="overflow-x-auto rounded-xl border border-white/10">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-white/10 text-left text-zinc-400">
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
                <td colSpan={5} className="p-6 text-center text-zinc-400">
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
                  className="border-b border-white/5 last:border-0"
                >
                  <td className="p-3 text-zinc-100">
                    {u.full_name || "—"}
                    {self && <span className="ml-1.5 text-xs text-zinc-400">(you)</span>}
                  </td>
                  <td className="p-3 text-zinc-300">{u.email}</td>
                  <td className="p-3">
                    {u.role === "club" || self ? (
                      <span className="text-zinc-200">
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
                        className="h-8 rounded-md border border-white/15 bg-transparent px-2 text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dz-accent)]"
                      >
                        {ROLE_CHOICES.map((r) => (
                          <option key={r} value={r} className="bg-zinc-900">
                            {ROLE_LABEL[r]}
                          </option>
                        ))}
                      </select>
                    )}
                  </td>
                  <td className="p-3">
                    {u.is_active ? (
                      <span className="text-emerald-300">Allowed</span>
                    ) : (
                      <span className="text-red-300">Blocked</span>
                    )}
                  </td>
                  <td className="p-3 text-right">
                    {!self && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => toggleBlock(u)}
                        className={u.is_active ? "text-red-300" : ""}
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
      <p className="text-xs text-zinc-500">
        Club logins are added and removed from the Clubs tab. Blocking a club
        owner here blocks only the login; the club stays listed.
      </p>
    </div>
  );
}
