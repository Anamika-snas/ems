"use client";

import type React from "react";
import { useState } from "react";
import type { TeamInvite } from "@/app/api/events/[id]/invites/route";
import { send, useApi } from "@/components/admin/kit";

type State = {
  available: boolean;
  sent: TeamInvite[];
  received: TeamInvite[];
};

/** The leader invites classmates by roll number or account email. */
export function InviteForm({ eventId }: { eventId: string }) {
  const api = useApi<State>(`/api/events/${eventId}/invites`);
  const [who, setWho] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  if (!api.data?.available) return null;

  const run = async (
    call: ReturnType<typeof send>,
    done: string,
    after?: () => void
  ) => {
    setBusy(true);
    const res = await call;
    setBusy(false);
    setNote({
      ok: res.ok,
      text: res.ok ? done : (res.error ?? "Try again."),
    });
    if (!res.ok) return;
    after?.();
    void api.reload();
  };

  const invite = (e: React.FormEvent) => {
    e.preventDefault();
    void run(
      send(`/api/events/${eventId}/invites`, "POST", { who: who.trim() }),
      "Invitation sent.",
      () => setWho("")
    );
  };

  return (
    <div>
      <form onSubmit={invite} className="flex flex-wrap items-end gap-2">
        <label className="min-w-[200px] flex-1">
          <span className="og-label">
            Invite by roll number or account email
          </span>
          <input
            className="og-input"
            value={who}
            onChange={(e) => setWho(e.target.value)}
            placeholder="24R21A0501"
            maxLength={200}
            autoComplete="off"
            required
          />
        </label>
        <button type="submit" className="og-ghost h-10" disabled={busy}>
          Invite
        </button>
      </form>
      {note && (
        <p
          role={note.ok ? "status" : "alert"}
          className={`og-note mt-2 ${note.ok ? "og-note--ok" : "og-note--err"}`}
        >
          {note.text}
        </p>
      )}
      {api.data.sent.length > 0 && (
        <ul className="mt-2 divide-y divide-[var(--og-line)] text-sm">
          {api.data.sent.map((i) => (
            <li key={i.id} className="flex items-center gap-3 py-2">
              <span className="min-w-0 flex-1 truncate">{i.person}</span>
              <span
                className={`og-pill ${i.status === "pending" ? "og-pill--wait" : "og-pill--bad"}`}
              >
                {i.status === "pending" ? "Invited" : "Declined"}
              </span>
              {i.status === "pending" && (
                <button
                  type="button"
                  className="og-ghost h-8 text-xs"
                  disabled={busy}
                  aria-label={`Take back the invitation to ${i.person}`}
                  onClick={() =>
                    run(
                      send(
                        `/api/events/${eventId}/invites?id=${i.id}`,
                        "DELETE"
                      ),
                      "Invitation taken back."
                    )
                  }
                >
                  Take back
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Invitations waiting for the signed-in student's answer. */
export function ReceivedInvites({
  eventId,
  getAcceptBody,
  onAccepted,
}: {
  eventId: string;
  /** Details for the registration, or a problem to show. */
  getAcceptBody: () => { body: Record<string, unknown> } | { problem: string };
  onAccepted: () => void;
}) {
  const api = useApi<State>(`/api/events/${eventId}/invites`);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!api.data?.received.length) return null;

  const answer = async (id: string, action: "accept" | "decline") => {
    setError(null);
    let extra = {};
    if (action === "accept") {
      const got = getAcceptBody();
      if ("problem" in got) return setError(got.problem);
      extra = got.body;
    }
    setBusy(true);
    const res = await send(`/api/events/${eventId}/invites`, "PATCH", {
      id,
      action,
      ...extra,
    });
    setBusy(false);
    if (!res.ok) return setError(res.error ?? "Try again.");
    if (action === "accept") onAccepted();
    else void api.reload();
  };

  return (
    <div className="mt-4">
      <h4 className="og-label">Invitations</h4>
      <ul className="divide-y divide-[var(--og-line)] text-sm">
        {api.data.received.map((i) => (
          <li key={i.id} className="flex flex-wrap items-center gap-3 py-2">
            <span className="min-w-0 flex-1">
              <strong>{i.team_name}</strong>
              <span className="block text-xs text-[var(--og-muted)]">
                from {i.person}
              </span>
            </span>
            <button
              type="button"
              className="og-btn og-btn--sm"
              disabled={busy}
              onClick={() => answer(i.id, "accept")}
            >
              Accept
            </button>
            <button
              type="button"
              className="og-ghost h-8 text-xs"
              disabled={busy}
              onClick={() => answer(i.id, "decline")}
            >
              Decline
            </button>
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="og-note og-note--err mt-2">
          {error}
        </p>
      )}
    </div>
  );
}
