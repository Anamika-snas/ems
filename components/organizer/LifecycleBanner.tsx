"use client";

import { useState } from "react";
import Link from "next/link";
import { Send } from "lucide-react";
import { StageBadge } from "@/components/events/StageBadge";
import { eventStage, type LifecycleEvent } from "@/lib/events/lifecycle";
import { submitProblems, type SubmitEvent } from "@/lib/events/submit-check";

type BannerEvent = LifecycleEvent &
  SubmitEvent & { id: string; review_feedback?: string | null };

const NEXT_STEP: Partial<Record<ReturnType<typeof eventStage>, string>> = {
  draft:
    "Only your club can see this draft. Fill in the details, then submit it for admin review.",
  submitted: "Sent to the admin. You'll see their decision here.",
  under_review:
    "The admin is reviewing it. Editing is paused until they decide.",
  rejected: "The admin asked for changes. Fix them and submit again.",
  approved: "Approved. It goes public at the go-live time the admin set.",
};

/** Where the event is in review, plus the "Submit for review" action. */
export function LifecycleBanner({
  event,
  onChanged,
}: {
  event: BannerEvent;
  onChanged: () => void;
}) {
  const stage = eventStage(event);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const canSubmit = stage === "draft" || stage === "rejected";
  const missing = canSubmit ? submitProblems(event) : [];

  const submit = async () => {
    setBusy(true);
    setMsg(null);
    setProblems([]);
    try {
      const res = await fetch(`/api/events/${event.id}/submit`, {
        method: "POST",
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMsg(body.error ?? "Could not submit the event.");
        setProblems(body.problems ?? []);
        return;
      }
      onChanged();
    } catch {
      setMsg("Network error. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const step = NEXT_STEP[stage];
  if (!step && !canSubmit) return null;
  const list = problems.length ? problems : missing;

  return (
    <section
      aria-label="Review status"
      className="og-glass og-rise mb-6 flex flex-col gap-3 p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center gap-3">
        <StageBadge stage={stage} />
        {step && <p className="og-sub flex-1 text-sm">{step}</p>}
        {canSubmit && (
          <button
            type="button"
            className="og-btn"
            onClick={submit}
            disabled={busy || missing.length > 0}
            title={
              missing.length ? "Fill in the missing details first" : undefined
            }
          >
            <Send className="size-4" aria-hidden />
            {busy
              ? "Submitting…"
              : stage === "rejected"
                ? "Resubmit for review"
                : "Submit for review"}
          </button>
        )}
      </div>
      {stage === "rejected" && event.review_feedback && (
        <div className="og-note og-note--err">
          <span>
            <strong>Admin feedback:</strong> {event.review_feedback}
          </span>
        </div>
      )}
      {msg && (
        <p role="alert" className="og-note og-note--err">
          {msg}
        </p>
      )}
      {canSubmit && list.length > 0 && (
        <div className="text-sm">
          <p className="og-label mb-1">Before you can submit</p>
          <ul className="og-sub list-disc space-y-0.5 pl-5">
            {list.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          <p className="og-sub mt-1 text-xs">
            Fix these in the{" "}
            <Link href={`/club/event/${event.id}/edit`} className="underline">
              event form
            </Link>
            , then submit.
          </p>
        </div>
      )}
    </section>
  );
}
