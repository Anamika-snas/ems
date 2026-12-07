"use client";

import { useEffect, useState } from "react";
import { Loader2, Megaphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Announcement } from "@/lib/announcements";

const AUDIENCE: Record<Announcement["audience"], string> = {
  all: "Everyone",
  students: "Students",
  clubs: "Clubs",
};

/** Admin: post college-wide notices; hide or show any notice, clubs' too. */
export function AdminAnnouncements() {
  const [list, setList] = useState<Announcement[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [audience, setAudience] = useState<Announcement["audience"]>("all");
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/admin/announcements", { cache: "no-store" })
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j?.error ?? "Couldn't load announcements.");
        setList(j.data.announcements);
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  const post = async () => {
    setBusy("new");
    setError(null);
    try {
      const r = await fetch("/api/admin/announcements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          body: body.trim(),
          audience,
        }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j?.error ?? "Couldn't post.");
      setList((l) => [j.data.announcement, ...(l ?? [])]);
      setTitle("");
      setBody("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't post.");
    } finally {
      setBusy(null);
    }
  };

  const toggle = async (a: Announcement) => {
    setBusy(a.id);
    setError(null);
    try {
      const r = await fetch(`/api/admin/announcements/${a.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: !a.is_active }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j?.error ?? "Couldn't update.");
      setList((l) =>
        (l ?? []).map((x) => (x.id === a.id ? j.data.announcement : x))
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't update.");
    } finally {
      setBusy(null);
    }
  };

  const ready = title.trim().length >= 3 && body.trim().length >= 5;
  return (
    <div className="grid gap-5">
      <form
        className="grid gap-3 rounded-xl border border-[var(--dz-border)] p-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) void post();
        }}
      >
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Megaphone className="size-4" aria-hidden /> New announcement
        </h2>
        <Input
          aria-label="Title"
          placeholder="Title"
          value={title}
          maxLength={120}
          onChange={(e) => setTitle(e.target.value)}
        />
        <textarea
          aria-label="Message"
          placeholder="Message"
          value={body}
          maxLength={4000}
          rows={4}
          onChange={(e) => setBody(e.target.value)}
          className="rounded-md border border-[var(--dz-border)] bg-[var(--dz-surface-1)] p-2 text-sm text-[var(--dz-text)]"
        />
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-sm text-[var(--dz-muted)]" htmlFor="ann-aud">
            For
          </label>
          <select
            id="ann-aud"
            value={audience}
            onChange={(e) =>
              setAudience(e.target.value as Announcement["audience"])
            }
            className="h-9 rounded-md border border-[var(--dz-border)] bg-[var(--dz-surface-1)] px-2 text-sm text-[var(--dz-text)]"
          >
            {Object.entries(AUDIENCE).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
          <Button
            type="submit"
            className="ml-auto"
            disabled={!ready || busy === "new"}
          >
            Post
          </Button>
        </div>
      </form>
      {error && (
        <p role="alert" className="text-sm text-[var(--dz-err)]">
          {error}
        </p>
      )}
      {!list ? (
        !error && (
          <p className="flex items-center gap-2 text-sm text-[var(--dz-muted)]">
            <Loader2 className="size-4 animate-spin" aria-hidden /> Loading…
          </p>
        )
      ) : list.length === 0 ? (
        <p className="text-sm text-[var(--dz-muted)]">No announcements yet.</p>
      ) : (
        <ul className="grid gap-3">
          {list.map((a) => (
            <li
              key={a.id}
              className={`rounded-xl border border-[var(--dz-border)] p-4 ${a.is_active ? "" : "opacity-60"}`}
            >
              <div className="flex flex-wrap items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{a.title}</p>
                  <p className="mt-0.5 text-xs text-[var(--dz-muted)]">
                    {a.club_name ? `${a.club_name}` : "Admin"} ·{" "}
                    {AUDIENCE[a.audience]}
                    {a.event_name ? ` · ${a.event_name}` : ""} ·{" "}
                    {new Date(a.created_at).toLocaleString("en-IN", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                    {!a.is_active && " · Hidden"}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy === a.id}
                  onClick={() => toggle(a)}
                >
                  {a.is_active ? "Hide" : "Show"}
                </Button>
              </div>
              <p className="mt-2 whitespace-pre-wrap text-sm text-[var(--dz-text)]">
                {a.body}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
