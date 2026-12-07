"use client";

import { useState } from "react";
import {
  AnnouncementCard,
  useAnnouncements,
} from "@/components/announcements/AnnouncementFeed";

/**
 * Club: post a notice to students registered for one of its events (or all
 * of them), hide its own notices, and read college notices for clubs.
 * The API checks the event is the club's own.
 */
export function ClubNotices({
  clubId,
  events,
}: {
  clubId: string | null;
  events: { id: string; name: string }[];
}) {
  const { list, setList, error } = useAnnouncements();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [eventId, setEventId] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const send = async (
    method: "POST" | "PATCH",
    payload: object,
    key: string
  ) => {
    setBusy(key);
    setMsg(null);
    try {
      const r = await fetch("/api/announcements", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j?.error ?? "Couldn't save.");
      return j.data.announcement;
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Couldn't save.");
      return null;
    } finally {
      setBusy(null);
    }
  };

  const post = async () => {
    const a = await send(
      "POST",
      {
        title: title.trim(),
        body: body.trim(),
        ...(eventId ? { event_id: eventId } : {}),
      },
      "new"
    );
    if (!a) return;
    setList((l) => [a, ...(l ?? [])]);
    setTitle("");
    setBody("");
  };

  const ready = title.trim().length >= 3 && body.trim().length >= 5;
  const field = "og-input w-full";

  return (
    <div className="mt-5 grid gap-5">
      <form
        className="og-glass grid gap-3 p-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) void post();
        }}
      >
        <p className="text-sm font-semibold text-[var(--og-text)]">
          Send a notice to your students
        </p>
        <input
          aria-label="Title"
          placeholder="Title"
          maxLength={120}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className={field}
        />
        <textarea
          aria-label="Message"
          placeholder="Message"
          rows={4}
          maxLength={4000}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          className={field}
        />
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Who gets it"
            value={eventId}
            onChange={(e) => setEventId(e.target.value)}
            className={`${field} w-auto`}
          >
            <option value="">Students in any of our events</option>
            {events.map((e) => (
              <option key={e.id} value={e.id}>
                Only: {e.name}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="og-btn ml-auto"
            disabled={!ready || busy === "new"}
          >
            Post notice
          </button>
        </div>
        {msg && (
          <p role="alert" className="og-note og-note--err">
            {msg}
          </p>
        )}
      </form>

      {error && <p className="og-sub">{error}</p>}
      {list && list.length === 0 && <p className="og-sub">No notices yet.</p>}
      {list && list.length > 0 && (
        <ul className="grid gap-3">
          {list.map((a) => (
            <AnnouncementCard
              key={a.id}
              a={a}
              tone="og"
              action={
                a.club_id && a.club_id === clubId ? (
                  <button
                    type="button"
                    className="text-xs font-medium text-[var(--og-muted)] hover:text-[var(--og-text)]"
                    disabled={busy === a.id}
                    onClick={async () => {
                      const u = await send(
                        "PATCH",
                        { id: a.id, is_active: !a.is_active },
                        a.id
                      );
                      if (u)
                        setList((l) =>
                          (l ?? []).map((x) => (x.id === a.id ? u : x))
                        );
                    }}
                  >
                    {a.is_active ? "Hide" : "Show"}
                  </button>
                ) : undefined
              }
            />
          ))}
        </ul>
      )}
    </div>
  );
}
