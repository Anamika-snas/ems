"use client";

import Link from "next/link";
import { useState } from "react";
import { Star } from "lucide-react";
import { EmptyCard, Panel } from "@/components/shell/Page";
import type { MyRegistrationRow } from "@/app/api/me/registrations/route";
import { useApi } from "@/components/admin/kit";
import { shortRange } from "@/components/organizer/format";

/** Events the student attended: feedback still to give, and given. */
export function FeedbackList() {
  const api = useApi<{
    registrations: MyRegistrationRow[];
    feedback_available: boolean;
  }>("/api/me/registrations");
  const [now] = useState(() => Date.now());

  if (api.error)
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
  if (!api.data) return <div className="og-skel h-40" />;
  if (!api.data.feedback_available)
    return <p className="og-sub">Feedback isn&apos;t set up yet.</p>;

  const attended = api.data.registrations.filter(
    (r) =>
      r.checked_in_at &&
      Date.parse(r.event.end_datetime || r.event.start_datetime || "") < now
  );
  const groups = [
    {
      id: "todo",
      title: "Waiting for you",
      none: "Nothing to rate",
      rows: attended.filter((r) => !r.feedback_given),
      empty: "After you attend an event and it ends, it shows up here.",
    },
    {
      id: "done",
      title: "Sent",
      none: "Nothing sent yet",
      rows: attended.filter((r) => r.feedback_given),
      empty: "Feedback you give shows here.",
    },
  ];

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {groups.map((g) => (
        <Panel key={g.id} title={g.title} count={g.rows.length}>
          {g.rows.length ? (
            <ul className="divide-y divide-[var(--og-line)]">
              {g.rows.map((r) => (
                <li
                  key={r.id}
                  className="flex flex-wrap items-center gap-3 py-3"
                >
                  <span className="min-w-0 flex-1">
                    <strong>{r.event.name}</strong>
                    <span className="og-sub block text-xs">
                      {[
                        shortRange(
                          r.event.start_datetime,
                          r.event.end_datetime
                        ),
                        r.event.club,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <Link
                    href={`/events/${r.event_id}#feedback`}
                    className={
                      r.feedback_given
                        ? "og-ghost h-8 text-xs"
                        : "og-btn og-btn--sm"
                    }
                  >
                    {r.feedback_given ? "View" : "Give feedback"}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyCard bare Icon={Star} title={g.none} text={g.empty} />
          )}
        </Panel>
      ))}
    </div>
  );
}
