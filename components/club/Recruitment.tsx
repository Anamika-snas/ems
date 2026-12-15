"use client";

import type React from "react";
import { useState } from "react";
import { send, useApi, when } from "@/components/admin/kit";
import {
  APPLICATION_STATUS,
  type ApplicationStatus,
  type JoinMode,
} from "@/lib/student/schemas";
import { fromLocalInput, toLocalInput } from "@/components/organizer/ist-input";

type Settings = {
  available: boolean;
  join_mode: JoinMode;
  recruitment_note: string | null;
  recruitment_closes_at: string | null;
};
type Application = {
  id: string;
  name: string | null;
  email: string;
  roll_no: string | null;
  branch: string | null;
  year_of_study: number | null;
  message: string;
  status: ApplicationStatus;
  review_note: string | null;
  created_at: string;
};

const MODES: [JoinMode, string, string][] = [
  ["open", "Anyone can join", "Students join at once from your club page."],
  ["apply", "By application", "Students apply and you decide."],
  ["closed", "Closed", "Nobody can join or apply for now."],
];

/** How students join, and the applications waiting for a decision. */
export function Recruitment({ onAccepted }: { onAccepted: () => void }) {
  const settings = useApi<Settings>("/api/club/recruitment");
  const apps = useApi<{ available: boolean; applications: Application[] }>(
    "/api/club/applications"
  );
  const [showAll, setShowAll] = useState(false);
  if (!settings.data?.available) return null;

  const all = apps.data?.applications ?? [];
  const waiting = all.filter(
    (a) => a.status === "submitted" || a.status === "under_review"
  );
  const list = showAll ? all : waiting;

  return (
    <section aria-labelledby="recruit-h" className="flex flex-col gap-4">
      <h2 id="recruit-h" className="og-h2">
        Joining
      </h2>
      <SettingsForm
        key={`${settings.data.join_mode}${settings.data.recruitment_closes_at}`}
        initial={settings.data}
        onSaved={settings.reload}
      />
      {(all.length > 0 || settings.data.join_mode === "apply") && (
        <>
          <div className="mt-2 flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold">
              Applications ({waiting.length} waiting)
            </h3>
            {all.length > waiting.length && (
              <button
                type="button"
                className="text-xs text-[var(--og-muted)] underline"
                onClick={() => setShowAll(!showAll)}
              >
                {showAll ? "Show waiting only" : "Show decided too"}
              </button>
            )}
          </div>
          {apps.error && (
            <p role="alert" className="og-note og-note--err">
              {apps.error}
            </p>
          )}
          {list.length === 0 ? (
            <p className="og-sub">No applications waiting.</p>
          ) : (
            <ul className="divide-y divide-[var(--og-line)]">
              {list.map((a) => (
                <Row
                  key={a.id}
                  a={a}
                  onDone={(status) => {
                    void apps.reload();
                    if (status === "accepted") onAccepted();
                  }}
                />
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

function SettingsForm({
  initial,
  onSaved,
}: {
  initial: Settings;
  onSaved: () => void;
}) {
  const [mode, setMode] = useState(initial.join_mode);
  const [note, setNote] = useState(initial.recruitment_note ?? "");
  const [closes, setCloses] = useState(
    toLocalInput(initial.recruitment_closes_at)
  );
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const res = await send("/api/club/recruitment", "PATCH", {
      join_mode: mode,
      recruitment_note: note.trim() || null,
      recruitment_closes_at: fromLocalInput(closes),
    });
    setBusy(false);
    setMsg({
      ok: res.ok,
      text: res.ok ? "Saved." : (res.error ?? "Could not save."),
    });
    if (res.ok) onSaved();
  };

  return (
    <form onSubmit={save} className="og-glass space-y-4 p-5">
      <fieldset className="grid gap-3 sm:grid-cols-3">
        <legend className="sr-only">How students join</legend>
        {MODES.map(([v, label, hint]) => (
          <label key={v} className="flex cursor-pointer gap-2.5 text-sm">
            <input
              type="radio"
              name="join_mode"
              className="mt-0.5 size-4"
              checked={mode === v}
              onChange={() => setMode(v)}
            />
            <span>
              <span className="font-medium">{label}</span>
              <span className="block text-xs text-[var(--og-muted)]">
                {hint}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      {mode === "apply" && (
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_240px]">
          <label>
            <span className="og-label">
              What you&apos;re looking for (optional)
            </span>
            <textarea
              className="og-input min-h-20 py-2"
              value={note}
              maxLength={1000}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
          <label>
            <span className="og-label">Applications close (IST, optional)</span>
            <input
              type="datetime-local"
              className="og-input"
              value={closes}
              onChange={(e) => setCloses(e.target.value)}
            />
          </label>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="og-btn og-btn--sm" disabled={busy}>
          {busy ? "Saving…" : "Save"}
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

function Row({
  a,
  onDone,
}: {
  a: Application;
  onDone: (status: string) => void;
}) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const open = a.status === "submitted" || a.status === "under_review";

  const decide = async (status: "under_review" | "accepted" | "rejected") => {
    setBusy(true);
    setError(null);
    const res = await send("/api/club/applications", "PATCH", {
      id: a.id,
      status,
      ...(note.trim() ? { note: note.trim() } : {}),
    });
    setBusy(false);
    if (!res.ok) return setError(res.error ?? "Could not save.");
    onDone(status);
  };

  return (
    <li className="py-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold">{a.name || a.email}</p>
          <p className="text-xs text-[var(--og-muted)]">
            {[
              a.roll_no,
              a.branch,
              a.year_of_study ? `Year ${a.year_of_study}` : null,
              when(a.created_at),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <span
          className={`og-pill ${a.status === "accepted" ? "og-pill--ok" : a.status === "rejected" ? "og-pill--bad" : "og-pill--wait"}`}
        >
          {APPLICATION_STATUS[a.status]}
        </span>
      </div>
      <p className="mt-2 whitespace-pre-line text-sm">{a.message}</p>
      {a.review_note && (
        <p className="mt-1 text-sm text-[var(--og-muted)]">
          Your note: {a.review_note}
        </p>
      )}
      {open && (
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <label className="min-w-[200px] flex-1">
            <span className="og-label">Note to the student (optional)</span>
            <input
              className="og-input"
              value={note}
              maxLength={1000}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="og-btn og-btn--sm"
            disabled={busy}
            onClick={() => decide("accepted")}
          >
            Accept
          </button>
          {a.status === "submitted" && (
            <button
              type="button"
              className="og-ghost"
              disabled={busy}
              onClick={() => decide("under_review")}
            >
              Mark under review
            </button>
          )}
          <button
            type="button"
            className="og-ghost"
            disabled={busy}
            onClick={() => decide("rejected")}
          >
            Reject
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="og-note og-note--err mt-2">
          {error}
        </p>
      )}
    </li>
  );
}
