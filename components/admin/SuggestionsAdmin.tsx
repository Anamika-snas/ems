"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  SUGGESTION_KINDS,
  SUGGESTION_STATUS,
  type SuggestionStatus,
} from "@/lib/student/schemas";
import {
  Alert,
  Field,
  Loading,
  NeedsMigration,
  Pill,
  inputCls,
  send,
  useApi,
  when,
} from "./kit";

type Suggestion = {
  id: string;
  kind: string;
  title: string;
  description: string;
  status: SuggestionStatus;
  review_note: string | null;
  created_at: string;
  user_name: string | null;
  user_email: string;
};

const TONE = {
  submitted: "warn",
  under_review: "info",
  accepted: "ok",
  rejected: "err",
} as const;
const isOpen = (s: Suggestion) =>
  s.status === "submitted" || s.status === "under_review";

/** Event ideas from students: take up for review, accept or reject. */
export function SuggestionsAdmin() {
  const api = useApi<{ available: boolean; suggestions: Suggestion[] }>(
    "/api/admin/suggestions"
  );
  const [show, setShow] = useState<"open" | "all">("open");

  if (api.error) return <Alert>{api.error}</Alert>;
  if (!api.data) return <Loading />;
  if (!api.data.available)
    return <NeedsMigration file="20261218000000_student_portal.sql" />;
  const all = api.data.suggestions;
  const list = show === "all" ? all : all.filter(isOpen);

  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label="Show" className="flex gap-1">
        {(["open", "all"] as const).map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={show === s}
            onClick={() => setShow(s)}
            className={`h-8 rounded-md px-3 text-xs ${show === s ? "bg-[var(--dz-surface-3)] text-[var(--dz-text)]" : "text-[var(--dz-muted)] hover:bg-[var(--dz-surface-1)]"}`}
          >
            {s === "open"
              ? `Waiting (${all.filter(isOpen).length})`
              : "All suggestions"}
          </button>
        ))}
      </div>
      {list.length === 0 ? (
        <p className="text-sm text-[var(--dz-muted)]">
          No suggestions {show === "open" ? "waiting" : "yet"}.
        </p>
      ) : (
        <ul className="divide-y divide-[var(--dz-border)]">
          {list.map((s) => (
            <Row key={s.id} s={s} onDone={api.reload} />
          ))}
        </ul>
      )}
    </div>
  );
}

function Row({ s, onDone }: { s: Suggestion; onDone: () => void }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const decide = async (status: SuggestionStatus) => {
    if (status === "rejected" && note.trim().length < 3)
      return setErr("Write a reason for the student.");
    setBusy(true);
    setErr(null);
    const res = await send("/api/admin/suggestions", "PATCH", {
      id: s.id,
      status,
      ...(note.trim() ? { note: note.trim() } : {}),
    });
    setBusy(false);
    if (!res.ok) return setErr(res.error ?? "Could not save.");
    onDone();
  };

  return (
    <li className="py-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold text-[var(--dz-text)]">{s.title}</h3>
          <p className="text-xs text-[var(--dz-muted)]">
            {SUGGESTION_KINDS.find((k) => k.value === s.kind)?.label ?? s.kind}{" "}
            · from {s.user_name || s.user_email} ({s.user_email}) ·{" "}
            {when(s.created_at)}
          </p>
        </div>
        <Pill tone={TONE[s.status]}>{SUGGESTION_STATUS[s.status]}</Pill>
      </div>
      <p className="mt-2 whitespace-pre-line text-sm text-[var(--dz-text)]">
        {s.description}
      </p>
      {s.review_note && (
        <p className="mt-2 text-sm text-[var(--dz-muted)]">
          Note: {s.review_note}
        </p>
      )}
      {isOpen(s) && (
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <Field
            label="Note to the student (required to reject)"
            className="min-w-[220px] flex-1"
          >
            <input
              value={note}
              maxLength={1000}
              onChange={(e) => setNote(e.target.value)}
              className={inputCls}
            />
          </Field>
          <Button size="sm" disabled={busy} onClick={() => decide("accepted")}>
            Accept
          </Button>
          {s.status === "submitted" && (
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => decide("under_review")}
            >
              Start review
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => decide("rejected")}
            className="text-[var(--dz-err)]"
          >
            Reject
          </Button>
        </div>
      )}
      {err && <Alert>{err}</Alert>}
    </li>
  );
}
