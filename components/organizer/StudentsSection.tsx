"use client";

import type React from "react";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { send, useApi } from "@/components/admin/kit";
import { RATINGS } from "@/lib/student/schemas";
import { fromLocalInput, toLocalInput } from "./ist-input";

type Options = {
  available: boolean;
  allow_cancellation: boolean;
  cancellation_closes_at: string | null;
  anonymous_feedback: boolean;
};
type Volunteer = {
  id: string;
  roll_no: string;
  name: string | null;
  duty: string;
};
type Scores = Record<(typeof RATINGS)[number][0], number | null>;
type Feedback = {
  available: boolean;
  count: number;
  averages: Scores | null;
  items: (Scores & { comments: string; name: string | null })[];
};

/** Cancellation and feedback rules, volunteers, and feedback received. */
export function StudentsSection({ eventId }: { eventId: string }) {
  const options = useApi<Options>(`/api/events/${eventId}/student-options`);
  if (options.error && !options.data)
    return (
      <p role="alert" className="og-note og-note--err">
        {options.error}
      </p>
    );
  if (!options.data) return <div className="og-skel h-72" />;
  if (!options.data.available)
    return (
      <p className="og-note og-note--info">
        This section needs a database update
        (20261218000000_student_portal.sql). Ask the admin to apply it.
      </p>
    );
  return (
    <div className="flex flex-col gap-10">
      <OptionsForm eventId={eventId} initial={options.data} />
      <Volunteers eventId={eventId} />
      <FeedbackResults eventId={eventId} />
    </div>
  );
}

function OptionsForm({
  eventId,
  initial,
}: {
  eventId: string;
  initial: Options;
}) {
  const [allow, setAllow] = useState(initial.allow_cancellation);
  const [until, setUntil] = useState(
    toLocalInput(initial.cancellation_closes_at)
  );
  const [anon, setAnon] = useState(initial.anonymous_feedback);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const res = await send(`/api/events/${eventId}/student-options`, "PATCH", {
      allow_cancellation: allow,
      cancellation_closes_at: allow ? fromLocalInput(until) : null,
      anonymous_feedback: anon,
    });
    setBusy(false);
    setMsg({
      ok: res.ok,
      text: res.ok ? "Saved." : (res.error ?? "Could not save."),
    });
  };

  return (
    <form onSubmit={save} aria-labelledby="rules-h">
      <h2 id="rules-h" className="og-h2">
        Rules for students
      </h2>
      <div className="mt-3 space-y-4 text-sm">
        <label className="flex items-center gap-2.5 max-md:min-h-11">
          <input
            type="checkbox"
            className="size-4 max-md:size-5"
            checked={allow}
            onChange={(e) => setAllow(e.target.checked)}
          />
          Students can cancel their registration
        </label>
        {allow && (
          <label className="block max-w-xs">
            <span className="og-label">
              Until (IST). Empty means until the event starts.
            </span>
            <input
              type="datetime-local"
              className="og-input"
              value={until}
              onChange={(e) => setUntil(e.target.value)}
            />
          </label>
        )}
        <label className="flex items-center gap-2.5 max-md:min-h-11">
          <input
            type="checkbox"
            className="size-4 max-md:size-5"
            checked={anon}
            onChange={(e) => setAnon(e.target.checked)}
          />
          Students can send feedback without their name
        </label>
      </div>
      <div className="mt-4 flex items-center gap-3">
        <button type="submit" className="og-btn og-btn--sm" disabled={busy}>
          {busy ? "Saving…" : "Save rules"}
        </button>
        {msg && (
          <span role={msg.ok ? "status" : "alert"} className="text-sm">
            {msg.text}
          </span>
        )}
      </div>
    </form>
  );
}

function Volunteers({ eventId }: { eventId: string }) {
  const url = `/api/events/${eventId}/volunteers`;
  const api = useApi<{ volunteers: Volunteer[] }>(url);
  const [roll, setRoll] = useState("");
  const [duty, setDuty] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (call: ReturnType<typeof send>) => {
    setBusy(true);
    setError(null);
    const res = await call;
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? "Try again.");
      return false;
    }
    void api.reload();
    return true;
  };

  return (
    <section aria-labelledby="vol-h">
      <h2 id="vol-h" className="og-h2">
        Volunteers
      </h2>
      <p className="og-sub mt-1">
        Students you list here get this on their activity profile.
      </p>
      <form
        className="mt-3 flex flex-wrap items-end gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (
            await run(
              send(url, "POST", { roll_no: roll.trim(), duty: duty.trim() })
            )
          ) {
            setRoll("");
            setDuty("");
          }
        }}
      >
        <label>
          <span className="og-label">Roll number</span>
          <input
            className="og-input uppercase"
            value={roll}
            onChange={(e) => setRoll(e.target.value)}
            placeholder="24R21A0501"
            maxLength={12}
            required
          />
        </label>
        <label className="min-w-[180px] flex-1">
          <span className="og-label">Duty (optional)</span>
          <input
            className="og-input"
            value={duty}
            onChange={(e) => setDuty(e.target.value)}
            placeholder="Registration desk"
            maxLength={120}
          />
        </label>
        <button type="submit" className="og-ghost h-10" disabled={busy}>
          Add
        </button>
      </form>
      {error && (
        <p role="alert" className="og-note og-note--err mt-2">
          {error}
        </p>
      )}
      {api.data && api.data.volunteers.length > 0 && (
        <ul className="mt-3 divide-y divide-[var(--og-line)] text-sm">
          {api.data.volunteers.map((v) => (
            <li key={v.id} className="flex items-center gap-3 py-2">
              <span className="min-w-0 flex-1">
                <span className="font-medium">{v.name || v.roll_no}</span>
                <span className="block text-xs text-[var(--og-muted)]">
                  {[v.name ? v.roll_no : null, v.duty]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              <button
                type="button"
                className="grid size-9 place-items-center rounded-md text-[var(--og-muted)] hover:text-red-300"
                aria-label={`Remove ${v.name || v.roll_no}`}
                disabled={busy}
                onClick={() => run(send(`${url}?id=${v.id}`, "DELETE"))}
              >
                <Trash2 className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function FeedbackResults({ eventId }: { eventId: string }) {
  const api = useApi<Feedback>(`/api/events/${eventId}/feedback`);
  const f = api.data;
  return (
    <section aria-labelledby="fb-h">
      <h2 id="fb-h" className="og-h2">
        Feedback{f?.count ? ` (${f.count})` : ""}
      </h2>
      {api.error ? (
        <p role="alert" className="og-note og-note--err mt-2">
          {api.error}
        </p>
      ) : !f ? (
        <div className="og-skel mt-3 h-24" />
      ) : f.count === 0 ? (
        <p className="og-sub mt-1">
          None yet. Students who were checked in can send it after the event.
        </p>
      ) : (
        <>
          <dl className="mt-3 flex flex-wrap gap-x-10 gap-y-3">
            {RATINGS.map(([k, label]) => (
              <div key={k}>
                <dt className="text-xs text-[var(--og-muted)]">{label}</dt>
                <dd className="text-xl font-semibold tabular-nums">
                  {f.averages?.[k] ?? "—"}
                  <span className="text-sm font-normal text-[var(--og-muted)]">
                    {" "}
                    / 5
                  </span>
                </dd>
              </div>
            ))}
          </dl>
          <ul className="mt-4 divide-y divide-[var(--og-line)] text-sm">
            {f.items
              .filter((i) => i.comments)
              .map((i, n) => (
                <li key={n} className="py-3">
                  <p className="whitespace-pre-line">{i.comments}</p>
                  <p className="mt-1 text-xs text-[var(--og-muted)]">
                    {i.name ?? "Anonymous"} · {i.overall} / 5 overall
                  </p>
                </li>
              ))}
          </ul>
        </>
      )}
    </section>
  );
}
