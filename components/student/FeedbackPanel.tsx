"use client";

import type React from "react";
import { useState } from "react";
import { Star } from "lucide-react";
import { send, useApi } from "@/components/admin/kit";
import { RATINGS } from "@/lib/student/schemas";
import { useHashTarget } from "./useHashTarget";

type Key = (typeof RATINGS)[number][0];
type Scores = Record<Key, number | null>;
type State = {
  available: boolean;
  attended: boolean;
  can_give: boolean;
  reason: string | null;
  anonymous_allowed: boolean;
  mine: (Scores & { comments: string; anonymous: boolean }) | null;
};

const BLANK: Scores = {
  overall: null,
  organization: null,
  speaker: null,
  venue: null,
};
const REQUIRED: Key[] = ["overall", "organization"];

/**
 * Feedback on the event page, for students the organizers checked in.
 * Nobody else sees it (the server refuses them too).
 */
export function FeedbackPanel({ eventId }: { eventId: string }) {
  const api = useApi<State>(`/api/events/${eventId}/feedback`);
  const [scores, setScores] = useState<Scores>(BLANK);
  const [comments, setComments] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const s = api.data;
  useHashTarget("feedback", !!s?.available && s.attended);
  if (!s?.available || !s.attended) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (REQUIRED.some((k) => !scores[k])) {
      setError("Rate the event overall and its organization.");
      return;
    }
    setBusy(true);
    setError(null);
    const res = await send(`/api/events/${eventId}/feedback`, "POST", {
      ...scores,
      comments: comments.trim(),
      anonymous,
    });
    setBusy(false);
    if (!res.ok) return setError(res.error ?? "Could not save.");
    void api.reload();
  };

  return (
    <section
      id="feedback"
      className="mt-16 scroll-mt-24 max-md:mt-8"
      aria-labelledby="feedback-h"
    >
      <h2 id="feedback-h" className="st-display">
        Your feedback
      </h2>
      {s.mine ? (
        <div className="st-dash mt-6 p-5 max-md:mt-4">
          <p className="text-sm">
            Thanks. The organizers have your feedback
            {s.mine.anonymous ? ", without your name" : ""}.
          </p>
          <dl className="mt-3 grid gap-1.5 text-sm sm:max-w-sm">
            {RATINGS.map(
              ([k, label]) =>
                s.mine![k] && (
                  <div key={k} className="flex justify-between gap-4">
                    <dt className="text-[var(--og-muted)]">{label}</dt>
                    <dd className="tabular-nums">{s.mine![k]} / 5</dd>
                  </div>
                )
            )}
          </dl>
          {s.mine.comments && (
            <p className="mt-3 whitespace-pre-line text-sm text-[var(--og-muted)]">
              {s.mine.comments}
            </p>
          )}
        </div>
      ) : !s.can_give ? (
        <p className="og-sub mt-4">{s.reason}</p>
      ) : (
        <form
          onSubmit={submit}
          className="st-dash mt-6 space-y-5 p-5 max-md:mt-4"
        >
          <div className="grid gap-5 sm:grid-cols-2">
            {RATINGS.map(([k, label]) => (
              <Stars
                key={k}
                name={k}
                label={label}
                optional={!REQUIRED.includes(k)}
                value={scores[k]}
                onChange={(v) => setScores({ ...scores, [k]: v })}
              />
            ))}
          </div>
          <label className="block">
            <span className="og-label">Suggestions (optional)</span>
            <textarea
              className="og-input min-h-24 py-2"
              value={comments}
              maxLength={2000}
              onChange={(e) => setComments(e.target.value)}
            />
          </label>
          {s.anonymous_allowed && (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4"
                checked={anonymous}
                onChange={(e) => setAnonymous(e.target.checked)}
              />
              Hide my name from the organizers
            </label>
          )}
          {error && (
            <p role="alert" className="og-note og-note--err">
              {error}
            </p>
          )}
          <button type="submit" className="og-btn" disabled={busy}>
            {busy ? "Sending…" : "Send feedback"}
          </button>
        </form>
      )}
    </section>
  );
}

function Stars({
  name,
  label,
  optional,
  value,
  onChange,
}: {
  name: string;
  label: string;
  optional: boolean;
  value: number | null;
  onChange: (v: number) => void;
}) {
  return (
    <fieldset>
      <legend className="og-label">
        {label}
        {optional && " (optional)"}
      </legend>
      <div className="flex">
        {[1, 2, 3, 4, 5].map((n) => (
          <label
            key={n}
            className="cursor-pointer rounded-md p-1.5 focus-within:outline focus-within:outline-2 focus-within:outline-[var(--og-violet)]"
          >
            <input
              type="radio"
              name={`fb-${name}`}
              className="sr-only"
              checked={value === n}
              onChange={() => onChange(n)}
            />
            <span className="sr-only">
              {n} star{n === 1 ? "" : "s"}
            </span>
            <Star
              aria-hidden
              className={`size-6 ${value && n <= value ? "fill-amber-400 text-amber-400" : "text-[var(--og-muted)]"}`}
            />
          </label>
        ))}
      </div>
    </fieldset>
  );
}
