"use client";

import { useEffect, useState } from "react";
import {
  Ban,
  Check,
  ExternalLink,
  MessageSquare,
  PlayCircle,
  Undo2,
  XCircle,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { StageBadge } from "@/components/events/StageBadge";
import { supabase } from "@/lib/supabase/browserClient";
import { categoryLabel, eventStage, hasEnded } from "@/lib/events/lifecycle";
import {
  formatDay,
  formatTime,
  istDate,
  type Session,
} from "@/lib/events/schedule";
import { submitProblems } from "@/lib/events/submit-check";

export type ReviewEvent = {
  id: string;
  name: string;
  status: string;
  description?: string | null;
  theme?: string | null;
  start_datetime?: string | null;
  end_datetime?: string | null;
  venue?: string | null;
  event_mode?: string | null;
  meeting_link?: string | null;
  event_type?: string | null;
  estimated_budget?: number | string | null;
  estimated_participants?: number | null;
  event_blueprint?: string | null;
  club_id?: string | null;
  clubs?: { name?: string | null } | null;
  category?: string | null;
  organising_department_id?: string | null;
  target_department_ids?: string[] | null;
  eligible_years?: number[] | null;
  eligible_branches?: string[] | null;
  registration_opens_at?: string | null;
  registration_closes_at?: string | null;
  participation?: string | null;
  team_min?: number | null;
  team_max?: number | null;
  max_participants?: number | null;
  registration_fee?: number | null;
  rules?: string | null;
  prizes?: string | null;
  contact_name?: string | null;
  contact_email?: string | null;
  contact_phone?: string | null;
  publish_at?: string | null;
  review_feedback?: string | null;
  results_status?: string | null;
  archived_at?: string | null;
  changes_requested_at?: string | null;
  cancel_reason?: string | null;
};

type Action =
  "start" | "approve" | "reject" | "request_changes" | "cancel" | "comment";

type HistoryRow = {
  id: string;
  actor_email: string | null;
  actor_role: string | null;
  action: string;
  details: Record<string, unknown>;
  created_at: string;
};

const ACTION_LABEL: Record<string, string> = {
  "event.submit": "Submitted for approval",
  "event.start": "Review started",
  "event.approve": "Approved",
  "event.reject": "Rejected",
  "event.request_changes": "Changes requested",
  "event.cancel": "Cancelled",
  "event.comment": "Comment",
  "event.update": "Edited",
  "event.publish_results": "Results published",
  "event.hide_results": "Results hidden",
  "event.archive": "Archived",
  "event.unarchive": "Unarchived",
};

type Dept = { id: string; code: string };

const when = (iso?: string | null) =>
  iso
    ? new Date(iso).toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "—";

/** Read the full event, then start review, approve or send it back. */
export function ReviewDialog({
  event,
  onClose,
  onDone,
}: {
  event: ReviewEvent | null;
  onClose: () => void;
  onDone: (id: string) => void;
}) {
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [depts, setDepts] = useState<Dept[]>([]);
  const [history, setHistory] = useState<HistoryRow[] | null>(null);
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from("departments")
      .select("id, code")
      .then(({ data }) => setDepts((data as Dept[]) ?? []));
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFeedback(event?.review_feedback ?? "");
    setError(null);
    setNote(null);
    setHistory(null);
    setSessions(null);
    if (!event) return;
    let live = true;
    fetch(`/api/oversight/events/${event.id}/history`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => live && setHistory(j?.data?.history ?? []))
      .catch(() => live && setHistory([]));
    fetch(`/api/events/${event.id}/sessions`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => live && setSessions(j?.data?.sessions ?? []))
      .catch(() => live && setSessions([]));
    return () => {
      live = false;
    };
  }, [event]);

  if (!event) return null;
  const stage = eventStage(event);
  const dept = (id?: string | null) =>
    depts.find((d) => d.id === id)?.code ?? "—";
  const missing = submitProblems(event);

  const act = async (action: Action) => {
    const needsNote: Action[] = [
      "reject",
      "request_changes",
      "cancel",
      "comment",
    ];
    if (needsNote.includes(action) && feedback.trim().length < 5) {
      setError(
        action === "cancel"
          ? "Give the reason for cancelling (at least 5 characters)."
          : "Write a note for the club (at least 5 characters)."
      );
      return;
    }
    if (
      action === "cancel" &&
      !window.confirm(
        `Cancel "${event.name}"? Registered students will see a notice. This can't be undone.`
      )
    )
      return;
    setBusy(action);
    setError(null);
    try {
      const res = await fetch(`/api/admin/events/${event.id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          feedback:
            action === "start" ? undefined : feedback.trim() || undefined,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body?.error ?? "Could not update the event.");
        return;
      }
      if (action === "comment") {
        // A comment changes nothing else: stay open and show it.
        setNote("Comment saved to the review history.");
        setFeedback("");
        const h = await fetch(`/api/oversight/events/${event.id}/history`, {
          cache: "no-store",
        }).then((r) => (r.ok ? r.json() : null));
        setHistory(h?.data?.history ?? history);
        return;
      }
      onDone(event.id);
    } catch {
      setError("Network error. Try again.");
    } finally {
      setBusy(null);
    }
  };

  const rows: [string, React.ReactNode][] = [
    ["Club", event.clubs?.name ?? "—"],
    ["Category", categoryLabel(event.category) ?? "—"],
    ["Organising department", dept(event.organising_department_id)],
    [
      "For departments",
      event.target_department_ids?.length
        ? event.target_department_ids.map(dept).join(", ")
        : "All",
    ],
    ["Starts", when(event.start_datetime)],
    ["Ends", when(event.end_datetime)],
    [
      "Where",
      event.event_mode === "online"
        ? (event.meeting_link ?? "Online")
        : [event.venue, event.event_mode === "hybrid" && event.meeting_link]
            .filter(Boolean)
            .join(" · ") || "—",
    ],
    [
      "Registration",
      `${when(event.registration_opens_at ?? event.publish_at)} → ${when(
        event.registration_closes_at ?? event.start_datetime
      )}`,
    ],
    [
      "Format",
      event.participation === "team" || event.participation === "both"
        ? `${event.participation === "both" ? "Individual or teams" : "Teams"} of ${event.team_min ?? "?"}–${event.team_max ?? "?"}`
        : "Individual",
    ],
    ["Capacity", event.max_participants ?? "No limit"],
    [
      "Fee",
      Number(event.registration_fee)
        ? `₹${Number(event.registration_fee).toLocaleString("en-IN")}`
        : "Free",
    ],
    [
      "Eligible",
      [
        event.eligible_years?.length
          ? `Years ${event.eligible_years.join(", ")}`
          : "All years",
        event.eligible_branches?.length
          ? event.eligible_branches.join(", ")
          : "all branches",
      ].join(" · "),
    ],
    [
      "Contact",
      [event.contact_name, event.contact_email, event.contact_phone]
        .filter(Boolean)
        .join(" · ") || "—",
    ],
    [
      "Budget",
      event.estimated_budget
        ? `₹${Number(event.estimated_budget).toLocaleString("en-IN")}`
        : "—",
    ],
  ];

  const canStart = stage === "submitted";
  const canDecide = stage === "submitted" || stage === "under_review";
  const canCancel = event.status === "approved" && !hasEnded(event);
  const button = (
    action: Action,
    label: string,
    busyLabel: string,
    icon: React.ReactNode,
    extra: Partial<React.ComponentProps<typeof Button>> = {}
  ) => (
    <Button
      variant="outline"
      disabled={!!busy}
      onClick={() => act(action)}
      {...extra}
    >
      {icon}
      {busy === action ? busyLabel : label}
    </Button>
  );

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[90dvh] max-w-[95vw] overflow-y-auto xl:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-3 text-xl">
            {event.name}
            <StageBadge stage={stage} />
          </DialogTitle>
        </DialogHeader>

        <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          {rows.map(([k, v]) => (
            <div key={k} className="min-w-0">
              <dt className="text-xs text-[var(--dz-muted)]">{k}</dt>
              <dd className="break-words text-[var(--dz-text)]">{v}</dd>
            </div>
          ))}
        </dl>

        {[
          ["Description", event.description ?? event.theme],
          ["Rules", event.rules],
          ["Prizes", event.prizes],
        ].map(
          ([k, v]) =>
            v && (
              <section key={k as string} className="text-sm">
                <h3 className="text-xs text-[var(--dz-muted)]">{k}</h3>
                <p className="whitespace-pre-line text-[var(--dz-text)]">{v}</p>
              </section>
            )
        )}

        {event.event_blueprint && (
          <Button variant="outline" size="sm" asChild className="w-fit">
            <a href={event.event_blueprint} target="_blank" rel="noreferrer">
              <ExternalLink className="h-4 w-4" /> Open blueprint (PDF)
            </a>
          </Button>
        )}

        {canDecide && missing.length > 0 && (
          <div className="rounded-md border border-[var(--dz-border)] p-3 text-sm">
            <p className="font-medium text-[var(--dz-warn)]">Missing details</p>
            <ul className="mt-1 list-disc pl-5 text-[var(--dz-muted)]">
              {missing.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          </div>
        )}

        {event.status === "cancelled" && (
          <p className="rounded-md border border-[var(--dz-border)] p-3 text-sm text-[var(--dz-err)]">
            Cancelled{event.cancel_reason ? `: ${event.cancel_reason}` : ""}
          </p>
        )}

        <section className="text-sm">
          <h3 className="text-xs text-[var(--dz-muted)]">Schedule</h3>
          {sessions === null ? (
            <p className="text-[var(--dz-muted)]">Loading…</p>
          ) : sessions.length === 0 ? (
            <p className="text-[var(--dz-muted)]">No sessions added.</p>
          ) : (
            <ol className="mt-1 divide-y divide-[var(--dz-border)] rounded-md border border-[var(--dz-border)]">
              {sessions.map((x) => (
                <li key={x.id} className="flex flex-wrap gap-x-3 px-3 py-2">
                  <span className="w-60 shrink-0 tabular-nums text-[var(--dz-muted)]">
                    {formatDay(istDate(x.starts_at))} ·{" "}
                    {formatTime(x.starts_at)}–{formatTime(x.ends_at)}
                  </span>
                  <span className="min-w-0 flex-1 text-[var(--dz-text)]">
                    {x.title}
                    {x.venue ? (
                      <span className="text-[var(--dz-muted)]">
                        {" "}
                        · {x.venue}
                      </span>
                    ) : null}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>

        <div className="space-y-3 border-t border-[var(--dz-border)] pt-4">
          <label className="block text-sm">
            <span className="text-[var(--dz-muted)]">
              {canCancel && !canDecide
                ? "Note to the club, or the reason for cancelling"
                : "Feedback to the club (needed to send back, reject or comment)"}
            </span>
            <textarea
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              rows={3}
              maxLength={2000}
              className="mt-1 w-full rounded-md border border-[var(--dz-border)] bg-[var(--dz-surface-1)] p-2 text-[var(--dz-text)]"
              placeholder="What should the club change?"
            />
          </label>
          {error && (
            <p role="alert" className="text-sm text-[var(--dz-err)]">
              {error}
            </p>
          )}
          {note && (
            <p role="status" className="text-sm text-[var(--dz-ok)]">
              {note}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {canStart &&
              button(
                "start",
                "Start review",
                "Starting…",
                <PlayCircle className="h-4 w-4" />
              )}
            {(canDecide || canCancel) &&
              button(
                "request_changes",
                "Request changes",
                "Sending…",
                <Undo2 className="h-4 w-4" />
              )}
            {canDecide &&
              button(
                "reject",
                "Reject",
                "Rejecting…",
                <XCircle className="h-4 w-4" />,
                {
                  className: "text-[var(--dz-err)]",
                }
              )}
            {canCancel &&
              button(
                "cancel",
                "Cancel event",
                "Cancelling…",
                <Ban className="h-4 w-4" />,
                {
                  className: "text-[var(--dz-err)]",
                }
              )}
            {button(
              "comment",
              "Add comment",
              "Saving…",
              <MessageSquare className="h-4 w-4" />,
              { variant: "ghost" }
            )}
            {canDecide && (
              <Button disabled={!!busy} onClick={() => act("approve")}>
                <Check className="h-4 w-4" />
                {busy === "approve" ? "Approving…" : "Approve"}
              </Button>
            )}
          </div>
          {canDecide && (
            <p className="text-xs text-[var(--dz-muted)]">
              Set the go-live time in Events after approving; with none it goes
              public right away. &ldquo;Request changes&rdquo; lets the club
              edit and submit again; &ldquo;Reject&rdquo; is a final no.
            </p>
          )}
        </div>

        <section className="text-sm">
          <h3 className="text-xs text-[var(--dz-muted)]">Review history</h3>
          {history === null ? (
            <p className="text-[var(--dz-muted)]">Loading…</p>
          ) : history.length === 0 ? (
            <p className="text-[var(--dz-muted)]">Nothing recorded yet.</p>
          ) : (
            <ol className="mt-1 space-y-2 border-l border-[var(--dz-border)] pl-4">
              {history.map((h) => (
                <li key={h.id}>
                  <p className="text-[var(--dz-text)]">
                    <span className="font-medium">
                      {ACTION_LABEL[h.action] ?? h.action}
                    </span>{" "}
                    <span className="text-[var(--dz-muted)]">
                      · {h.actor_email ?? "system"} · {when(h.created_at)}
                    </span>
                  </p>
                  {typeof h.details?.feedback === "string" && (
                    <p className="whitespace-pre-line text-[var(--dz-muted)]">
                      {h.details.feedback}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          )}
        </section>
      </DialogContent>
    </Dialog>
  );
}
