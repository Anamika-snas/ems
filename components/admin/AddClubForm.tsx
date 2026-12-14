"use client";

import type React from "react";
import { useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import logger from "@/lib/logger";

/**
 * Admin "Add club" form: makes the club and its login. The club list
 * itself lives in ClubsManager (All clubs).
 */
export function AddClubForm({ onCreated }: { onCreated: () => void }) {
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
