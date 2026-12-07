"use client";

import type React from "react";
import { useCallback, useEffect, useState } from "react";
import { Loader2, Plus, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import logger from "@/lib/logger";
import type { AdminClub } from "@/app/api/admin/clubs/route";

/**
 * Admin: add clubs (with their login), and soft remove / restore them.
 * Clubs can't sign themselves up, so this is the only way a club appears.
 */
export function ManageClubs() {
  const [clubs, setClubs] = useState<AdminClub[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading"
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/clubs", { cache: "no-store" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error || "Could not load clubs");
      setClubs(body.data.clubs);
      setStatus("ready");
    } catch (e) {
      logger.error("[admin] clubs load failed:", e);
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    // Loads once on mount; state is set after the fetch.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const setActive = async (club: AdminClub, is_active: boolean) => {
    if (
      !is_active &&
      !window.confirm(
        `Remove "${club.name}"? It disappears from the site and its login stops working. Its events stay, and you can restore it later.`
      )
    )
      return;
    setBusyId(club.id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/clubs/${club.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body?.error || "Could not update the club.");
        return;
      }
      setClubs((prev) =>
        prev.map((c) =>
          c.id === club.id
            ? {
                ...c,
                is_active,
                owner: c.owner ? { ...c.owner, is_active } : c.owner,
              }
            : c
        )
      );
    } finally {
      setBusyId(null);
    }
  };

  const active = clubs.filter((c) => c.is_active);
  const removed = clubs.filter((c) => !c.is_active);

  return (
    <div className="flex flex-col gap-6">
      <AddClubForm onCreated={load} />

      {error && (
        <p role="alert" className="text-sm text-[var(--dz-err)]">
          {error}
        </p>
      )}

      {status === "loading" && (
        <p className="flex items-center gap-2 text-sm text-[var(--dz-muted)]">
          <Loader2 className="size-4 animate-spin" aria-hidden /> Loading clubs…
        </p>
      )}
      {status === "error" && (
        <p role="alert" className="text-sm text-[var(--dz-err)]">
          Could not load clubs.{" "}
          <button type="button" className="underline" onClick={() => load()}>
            Try again
          </button>
        </p>
      )}

      {status === "ready" && (
        <>
          <ClubTable
            title={`Active clubs (${active.length})`}
            clubs={active}
            busyId={busyId}
            empty="No clubs yet. Add one above."
            action={(c) => (
              <Button
                size="sm"
                variant="outline"
                disabled={busyId === c.id}
                onClick={() => setActive(c, false)}
                className="text-[var(--dz-err)]"
              >
                <Trash2 className="size-3.5" aria-hidden />
                Remove
                <span className="sr-only"> {c.name}</span>
              </Button>
            )}
          />
          {removed.length > 0 && (
            <ClubTable
              title={`Removed clubs (${removed.length})`}
              clubs={removed}
              busyId={busyId}
              empty=""
              action={(c) => (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busyId === c.id}
                  onClick={() => setActive(c, true)}
                >
                  <RotateCcw className="size-3.5" aria-hidden />
                  Restore
                  <span className="sr-only"> {c.name}</span>
                </Button>
              )}
            />
          )}
        </>
      )}
    </div>
  );
}

function ClubTable({
  title,
  clubs,
  busyId,
  empty,
  action,
}: {
  title: string;
  clubs: AdminClub[];
  busyId: string | null;
  empty: string;
  action: (club: AdminClub) => React.ReactNode;
}) {
  return (
    <section>
      <h2 className="mb-2 text-sm font-semibold text-[var(--dz-text)]">
        {title}
      </h2>
      {clubs.length === 0 ? (
        <p className="text-sm text-[var(--dz-muted)]">{empty}</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[var(--dz-border)]">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[var(--dz-border)] text-left text-[var(--dz-muted)]">
                <th className="p-3 font-medium">Club</th>
                <th className="p-3 font-medium">Login email</th>
                <th className="p-3 font-medium">Login</th>
                <th className="p-3 font-medium">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {clubs.map((c) => (
                <tr
                  key={c.id}
                  aria-busy={busyId === c.id}
                  className="border-b border-[var(--dz-border)] last:border-0"
                >
                  <td className="p-3 font-medium text-[var(--dz-text)]">
                    {c.name || "Unnamed club"}
                  </td>
                  <td className="p-3 text-[var(--dz-muted)]">
                    {c.owner?.email || c.email || "—"}
                  </td>
                  <td className="p-3">
                    {c.owner?.is_active === false ? (
                      <span className="text-[var(--dz-err)]">Blocked</span>
                    ) : (
                      <span className="text-[var(--dz-ok)]">Can sign in</span>
                    )}
                  </td>
                  <td className="p-3 text-right">{action(c)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function AddClubForm({ onCreated }: { onCreated: () => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch("/api/admin/clubs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          ...(password ? { password } : {}),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNote({ ok: false, text: body?.error || "Could not add the club." });
        return;
      }
      setNote({
        ok: true,
        text: `Added ${name.trim()}. Share the login email and password with the club.`,
      });
      setName("");
      setEmail("");
      setPassword("");
      onCreated();
    } catch (err) {
      logger.error("[admin] add club failed:", err);
      setNote({ ok: false, text: "Something went wrong. Please try again." });
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <div>
        <Button onClick={() => setOpen(true)}>
          <Plus className="size-4" aria-hidden />
          Add club
        </Button>
        {note?.ok && (
          <p role="status" className="mt-2 text-sm text-[var(--dz-ok)]">
            {note.text}
          </p>
        )}
      </div>
    );
  }

  return (
    <form
      onSubmit={submit}
      className="grid gap-4 rounded-xl border border-[var(--dz-border)] p-4 sm:grid-cols-3"
      aria-busy={busy}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="club-name">Club name</Label>
        <Input
          id="club-name"
          required
          minLength={2}
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={busy}
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="club-email">Login email</Label>
        <Input
          id="club-email"
          type="email"
          required
          autoComplete="off"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={busy}
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="club-password">Password (8+ characters)</Label>
        <Input
          id="club-password"
          type="text"
          autoComplete="new-password"
          minLength={8}
          maxLength={128}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={busy}
        />
        <p className="text-xs text-[var(--dz-muted)]">
          Leave empty only if this email already has an account.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
        <Button type="submit" disabled={busy}>
          {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {busy ? "Adding…" : "Add club"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={busy}
          onClick={() => {
            setOpen(false);
            setNote(null);
          }}
        >
          Cancel
        </Button>
        {note && (
          <p
            role={note.ok ? "status" : "alert"}
            className={`text-sm ${note.ok ? "text-[var(--dz-ok)]" : "text-[var(--dz-err)]"}`}
          >
            {note.text}
          </p>
        )}
      </div>
    </form>
  );
}
