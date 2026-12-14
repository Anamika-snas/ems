"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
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

type Req = {
  id: string;
  name: string;
  category: string;
  description: string;
  objectives: string;
  proposed_faculty: string;
  contact_email: string;
  requested_by_name: string | null;
  status: "pending" | "approved" | "rejected" | "withdrawn";
  review_note: string | null;
  reviewed_at: string | null;
  created_at: string;
};

const TONE = {
  pending: "warn",
  approved: "ok",
  rejected: "err",
  withdrawn: "muted",
} as const;

/** Requests to start a club: approve (creates the club + login) or reject. */
export function ClubRequests() {
  const api = useApi<{ available: boolean; requests: Req[] }>(
    "/api/admin/club-requests"
  );
  const [show, setShow] = useState<"pending" | "all">("pending");

  if (api.error) return <Alert>{api.error}</Alert>;
  if (!api.data) return <Loading />;
  if (!api.data.available)
    return <NeedsMigration file="20261217000000_admin_governance.sql" />;
  const list = api.data.requests.filter(
    (r) => show === "all" || r.status === "pending"
  );

  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label="Show" className="flex gap-1">
        {(["pending", "all"] as const).map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={show === s}
            onClick={() => setShow(s)}
            className={`h-8 rounded-md px-3 text-xs ${show === s ? "bg-[var(--dz-surface-3)] text-[var(--dz-text)]" : "text-[var(--dz-muted)] hover:bg-[var(--dz-surface-1)]"}`}
          >
            {s === "pending"
              ? `Waiting (${api.data!.requests.filter((r) => r.status === "pending").length})`
              : "All requests"}
          </button>
        ))}
      </div>
      <p className="text-xs text-[var(--dz-muted)]">
        Students and faculty send requests from their profile page (&ldquo;Start
        a club&rdquo;).
      </p>
      {list.length === 0 ? (
        <p className="text-sm text-[var(--dz-muted)]">
          No requests {show === "pending" ? "waiting" : "yet"}.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {list.map((r) => (
            <RequestCard key={r.id} r={r} onDone={api.reload} />
          ))}
        </ul>
      )}
    </div>
  );
}

function RequestCard({ r, onDone }: { r: Req; onDone: () => void }) {
  const [mode, setMode] = useState<null | "approve" | "reject">(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const decide = async () => {
    setBusy(true);
    setErr(null);
    const body =
      mode === "approve"
        ? {
            action: "approve",
            email: email.trim(),
            ...(password ? { password } : {}),
            ...(note.trim() ? { note: note.trim() } : {}),
          }
        : { action: "reject", note: note.trim() };
    const res = await send(`/api/admin/club-requests/${r.id}`, "PATCH", body);
    setBusy(false);
    if (!res.ok) return setErr(res.error ?? "Could not save.");
    onDone();
  };

  return (
    <li className="rounded-xl border border-[var(--dz-border)] p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold text-[var(--dz-text)]">{r.name}</h3>
          <p className="text-xs text-[var(--dz-muted)]">
            {r.category} · from {r.requested_by_name || r.contact_email} (
            {r.contact_email}) · {when(r.created_at)}
          </p>
        </div>
        <Pill tone={TONE[r.status]}>{r.status}</Pill>
      </div>
      <p className="mt-3 whitespace-pre-line text-sm text-[var(--dz-text)]">
        {r.description}
      </p>
      {r.objectives && (
        <p className="mt-2 whitespace-pre-line text-sm text-[var(--dz-muted)]">
          <span className="font-medium">Objectives: </span>
          {r.objectives}
        </p>
      )}
      {r.proposed_faculty && (
        <p className="mt-1 text-sm text-[var(--dz-muted)]">
          <span className="font-medium">Proposed coordinator: </span>
          {r.proposed_faculty}
        </p>
      )}
      {r.review_note && (
        <p className="mt-2 text-sm text-[var(--dz-muted)]">
          Decision note: {r.review_note}
        </p>
      )}

      {r.status === "pending" &&
        (mode === null ? (
          <div className="mt-4 flex gap-2">
            <Button size="sm" onClick={() => setMode("approve")}>
              Approve
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setMode("reject")}
              className="text-[var(--dz-err)]"
            >
              Reject
            </Button>
          </div>
        ) : (
          <div className="mt-4 grid gap-3 border-t border-[var(--dz-border)] pt-4 sm:grid-cols-2">
            {mode === "approve" && (
              <>
                <Field
                  label="Club login email"
                  hint="The club signs in with this."
                >
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className={inputCls}
                  />
                </Field>
                <Field
                  label="Password (8+ characters)"
                  hint="Leave empty only if this email already has an account."
                >
                  <input
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="new-password"
                    className={inputCls}
                  />
                </Field>
              </>
            )}
            <Field
              label={
                mode === "reject" ? "Reason (required)" : "Note (optional)"
              }
              className="sm:col-span-2"
            >
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={2}
                maxLength={1000}
                className={`${inputCls} h-auto py-2`}
              />
            </Field>
            {err && (
              <div className="sm:col-span-2">
                <Alert>{err}</Alert>
              </div>
            )}
            <div className="flex gap-2 sm:col-span-2">
              <Button
                size="sm"
                onClick={decide}
                disabled={
                  busy ||
                  (mode === "approve" ? !email.trim() : note.trim().length < 3)
                }
              >
                {busy
                  ? "Saving…"
                  : mode === "approve"
                    ? "Create club"
                    : "Reject request"}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setMode(null)}
                disabled={busy}
              >
                Cancel
              </Button>
            </div>
          </div>
        ))}
    </li>
  );
}
