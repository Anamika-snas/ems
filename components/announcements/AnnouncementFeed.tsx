"use client";

import { useCallback, useEffect, useState } from "react";
import { Megaphone } from "lucide-react";
import type { Announcement } from "@/lib/announcements";
import { useSessionState } from "@/lib/session-state";

type Tone = "dz" | "og";

const fmt = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });

/** Loads /api/announcements (already scoped to the viewer's role). */
export function useAnnouncements() {
  const [list, setList] = useSessionState<Announcement[] | null>(
    "announcements",
    null
  );
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/announcements", { cache: "no-store" });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j?.error ?? "Couldn't load notices.");
      setList(j.data.announcements);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [setList]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);
  return { list, setList, error, reload: load };
}

/** One notice card. `action` renders on the right (e.g. Hide for clubs). */
export function AnnouncementCard({
  a,
  tone = "dz",
  action,
}: {
  a: Announcement;
  tone?: Tone;
  action?: React.ReactNode;
}) {
  const muted =
    tone === "og" ? "text-[var(--og-dim)]" : "text-[var(--dz-muted)]";
  return (
    <li
      className={`${tone === "og" ? "og-glass" : "dz-card"} p-4 ${a.is_active ? "" : "opacity-60"}`}
    >
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[color-mix(in_srgb,var(--dz-accent,#7c3aed)_15%,transparent)] text-[var(--dz-accent,#a78bfa)]">
          <Megaphone className="size-4" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{a.title}</p>
          <p className={`mt-0.5 text-xs ${muted}`}>
            {a.club_name ?? "College"}
            {a.event_name ? ` · ${a.event_name}` : ""} · {fmt(a.created_at)}
            {!a.is_active && " · Hidden"}
          </p>
          <p className="mt-2 whitespace-pre-wrap text-sm">{a.body}</p>
        </div>
        {action}
      </div>
    </li>
  );
}

/** Read-only list of notices for the signed-in viewer (students). */
export function AnnouncementFeed() {
  const { list, error } = useAnnouncements();
  if (error || !list || list.length === 0) return null;
  return (
    <section aria-labelledby="notices-h" className="grid gap-3">
      <h2 id="notices-h" className="text-sm font-semibold">
        Notices
      </h2>
      <ul className="grid gap-3">
        {list.slice(0, 20).map((a) => (
          <AnnouncementCard key={a.id} a={a} />
        ))}
      </ul>
    </section>
  );
}
