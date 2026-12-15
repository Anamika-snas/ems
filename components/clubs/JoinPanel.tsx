"use client";

import type React from "react";
import { useState } from "react";
import { Bell, BellRing } from "lucide-react";
import { day, send, useApi } from "@/components/admin/kit";
import {
  APPLICATION_STATUS,
  type ApplicationStatus,
  type JoinMode,
} from "@/lib/student/schemas";

export type JoinInfo = {
  mode: JoinMode;
  open: boolean;
  note: string | null;
  closes_at: string | null;
  application: {
    id: string;
    status: ApplicationStatus;
    review_note: string | null;
    created_at: string;
  } | null;
};

/** Follow / unfollow (students). Hidden until following is set up. */
export function FollowButton({ clubId }: { clubId: string }) {
  const api = useApi<{
    available: boolean;
    following: boolean;
    followers: number;
  }>(`/api/clubs/${clubId}/follow`);
  const [busy, setBusy] = useState(false);
  const d = api.data;
  if (!d?.available) return null;
  const toggle = async () => {
    setBusy(true);
    const res = await send<{ following: boolean; followers: number }>(
      `/api/clubs/${clubId}/follow`,
      d.following ? "DELETE" : "POST"
    );
    setBusy(false);
    if (res.ok && res.data) api.setData({ available: true, ...res.data });
  };
  const Icon = d.following ? BellRing : Bell;
  return (
    <button
      type="button"
      className="dz-btn dz-btn--ghost"
      aria-pressed={d.following}
      disabled={busy}
      onClick={toggle}
      title="Get this club's announcements and recruitment news"
    >
      <Icon className="size-4" aria-hidden />
      {d.following ? "Following" : "Follow"}
      {d.followers > 0 && (
        <span className="text-[var(--dz-faint)]">{d.followers}</span>
      )}
    </button>
  );
}

/** For clubs that recruit by application: status, or the form. */
export function ApplyPanel({
  clubId,
  info,
  onChanged,
}: {
  clubId: string;
  info: JoinInfo;
  onChanged: () => void;
}) {
  const [writing, setWriting] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const app = info.application;
  const waiting = app?.status === "submitted" || app?.status === "under_review";

  const run = async (method: "POST" | "DELETE", body?: unknown) => {
    setBusy(true);
    setError(null);
    const res = await send(`/api/clubs/${clubId}/apply`, method, body);
    setBusy(false);
    if (!res.ok) return setError(res.error ?? "Try again.");
    setWriting(false);
    setMessage("");
    onChanged();
  };

  return (
    <div className="flex max-w-sm flex-col items-start gap-2 text-sm">
      {app && app.status !== "withdrawn" && (
        <p role="status">
          Application of {day(app.created_at)}:{" "}
          <strong>{APPLICATION_STATUS[app.status]}</strong>
          {app.review_note && (
            <span className="block text-[var(--dz-muted)]">
              {app.review_note}
            </span>
          )}
        </p>
      )}
      {waiting ? (
        <button
          type="button"
          className="text-xs text-[var(--dz-muted)] underline"
          disabled={busy}
          onClick={() => confirm("Withdraw your application?") && run("DELETE")}
        >
          Withdraw application
        </button>
      ) : !info.open ? (
        <p className="text-[var(--dz-muted)]">
          Not taking new members right now. Follow the club to hear when it
          recruits.
        </p>
      ) : writing ? (
        <form
          className="w-full space-y-2"
          onSubmit={(e: React.FormEvent) => {
            e.preventDefault();
            void run("POST", { message: message.trim() });
          }}
        >
          {info.note && (
            <p className="whitespace-pre-line text-[var(--dz-muted)]">
              {info.note}
            </p>
          )}
          <label className="block">
            <span className="og-label">Why do you want to join?</span>
            <textarea
              className="og-input min-h-28 py-2"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              minLength={20}
              maxLength={2000}
              required
            />
          </label>
          <div className="flex gap-2">
            <button
              type="submit"
              className="dz-btn dz-btn--primary"
              disabled={busy}
            >
              {busy ? "Sending…" : "Send application"}
            </button>
            <button
              type="button"
              className="dz-btn dz-btn--ghost"
              onClick={() => setWriting(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <>
          <button
            type="button"
            className="dz-btn dz-btn--primary"
            onClick={() => setWriting(true)}
          >
            {app?.status === "rejected" ? "Apply again" : "Apply to join"}
          </button>
          {info.closes_at && (
            <p className="text-xs text-[var(--dz-faint)]">
              Applications close {day(info.closes_at)}
            </p>
          )}
        </>
      )}
      {error && (
        <p role="alert" className="text-xs text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}
