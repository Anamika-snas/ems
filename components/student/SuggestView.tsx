"use client";

import { Lightbulb } from "lucide-react";
import { EmptyCard, Panel } from "@/components/shell/Page";
import type React from "react";
import { useState } from "react";
import { day, send, useApi } from "@/components/admin/kit";
import {
  SUGGESTION_KINDS,
  SUGGESTION_STATUS,
  type SuggestionStatus,
} from "@/lib/student/schemas";

type Suggestion = {
  id: string;
  kind: string;
  title: string;
  description: string;
  status: SuggestionStatus;
  review_note: string | null;
  created_at: string;
};
const PILL: Record<SuggestionStatus, string> = {
  submitted: "og-pill og-pill--wait",
  under_review: "og-pill og-pill--warn",
  accepted: "og-pill og-pill--ok",
  rejected: "og-pill og-pill--bad",
};
const EMPTY = {
  kind: SUGGESTION_KINDS[0].value as string,
  title: "",
  description: "",
};

/** Send an event idea to the college and follow what happens to it. */
export function SuggestView() {
  const api = useApi<{ available: boolean; suggestions: Suggestion[] }>(
    "/api/suggestions"
  );
  const [f, setF] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  if (api.error && !api.data)
    return (
      <p role="alert" className="og-note og-note--err">
        {api.error}
        <button
          type="button"
          onClick={api.reload}
          className="ml-auto underline"
        >
          Retry
        </button>
      </p>
    );
  if (!api.data) return <div className="og-skel h-72" />;
  if (!api.data.available)
    return (
      <p className="og-note og-note--info">
        Suggestions aren&apos;t switched on yet. Please check back later.
      </p>
    );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNote(null);
    const res = await send("/api/suggestions", "POST", {
      ...f,
      title: f.title.trim(),
      description: f.description.trim(),
    });
    setBusy(false);
    if (!res.ok)
      return setNote({ ok: false, text: res.error ?? "Could not send." });
    setF(EMPTY);
    setNote({ ok: true, text: "Sent. The college admin will review it." });
    void api.reload();
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Your idea">
        <form onSubmit={submit} className="space-y-4">
          <label className="block">
            <span className="og-label">Type</span>
            <select
              className="og-input"
              value={f.kind}
              onChange={(e) => setF({ ...f, kind: e.target.value })}
            >
              {SUGGESTION_KINDS.map((k) => (
                <option key={k.value} value={k.value}>
                  {k.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="og-label">Title</span>
            <input
              className="og-input"
              value={f.title}
              onChange={(e) => setF({ ...f, title: e.target.value })}
              minLength={3}
              maxLength={160}
              required
            />
          </label>
          <label className="block">
            <span className="og-label">
              What should happen, and who is it for?
            </span>
            <textarea
              className="og-input min-h-36 py-2"
              value={f.description}
              onChange={(e) => setF({ ...f, description: e.target.value })}
              minLength={20}
              maxLength={4000}
              required
            />
          </label>
          {note && (
            <p
              role={note.ok ? "status" : "alert"}
              className={`og-note ${note.ok ? "og-note--ok" : "og-note--err"}`}
            >
              {note.text}
            </p>
          )}
          <button type="submit" className="og-btn" disabled={busy}>
            {busy ? "Sending…" : "Send suggestion"}
          </button>
        </form>
      </Panel>

      <Panel title="Your suggestions" count={api.data.suggestions.length}>
        {api.data.suggestions.length === 0 ? (
          <EmptyCard
            bare
            Icon={Lightbulb}
            title="Nothing sent yet"
            text="Your suggestions and the college's answers show here."
          />
        ) : (
          <ul className="divide-y divide-[var(--og-line)]">
            {api.data.suggestions.map((s) => (
              <li key={s.id} className="py-3">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-semibold">{s.title}</p>
                  <span className={PILL[s.status]}>
                    {SUGGESTION_STATUS[s.status]}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[var(--og-muted)]">
                  {SUGGESTION_KINDS.find((k) => k.value === s.kind)?.label} ·{" "}
                  {day(s.created_at)}
                </p>
                {s.review_note && (
                  <p className="mt-1.5 text-sm text-[var(--og-muted)]">
                    College: {s.review_note}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
