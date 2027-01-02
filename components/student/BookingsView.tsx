"use client";

import type React from "react";
import { useMemo, useState } from "react";
import Link from "next/link";
import { CalendarDays, Clock, MapPin, Ticket, Users } from "lucide-react";
import type { MyTeam } from "@/types/api";
import type { MyRegistrationRow } from "@/types/api";
import { send, useApi } from "@/components/admin/kit";
import { shortRange } from "@/components/organizer/format";
import { EmptyCard } from "@/components/shell/Page";
import { CheckinPass } from "./CheckinPass";
import { TeamList } from "./TeamList";

type When = "upcoming" | "past";
const timeFmt = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
});
const dateTimeFmt = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
});

function statusPill(r: MyRegistrationRow) {
  if (r.event.cancelled)
    return <span className="og-pill og-pill--bad">Event cancelled</span>;
  if (r.checked_in_at)
    return <span className="og-pill og-pill--ok">Attended</span>;
  if (r.status === "waitlist")
    return <span className="og-pill og-pill--wait">Waitlist</span>;
  if (r.status === "confirmed")
    return <span className="og-pill og-pill--ok">Confirmed</span>;
  if (r.status === "rejected")
    return <span className="og-pill og-pill--bad">Declined</span>;
  return <span className="og-pill og-pill--warn">Pending</span>;
}

const endOf = (r: MyRegistrationRow) =>
  new Date(r.event.end_datetime || r.event.start_datetime || 0).getTime();

/** The student's registrations as ticket stubs, upcoming or past. */
export function BookingsView() {
  const api = useApi<{ registrations: MyRegistrationRow[] }>(
    "/api/me/registrations"
  );
  const teamsApi = useApi<{ teams: MyTeam[] }>("/api/me/teams");
  const teams = teamsApi.data?.teams ?? [];
  const [picked, setPicked] = useState<When | null>(null);
  const [now] = useState(() => Date.now());

  const rows = useMemo(() => api.data?.registrations ?? [], [api.data]);
  const split = useMemo(
    () => ({
      upcoming: rows
        .filter((r) => endOf(r) >= now)
        .sort((a, b) => endOf(a) - endOf(b)),
      past: rows
        .filter((r) => endOf(r) < now)
        .sort((a, b) => endOf(b) - endOf(a)),
    }),
    [rows, now]
  );

  // Until the student picks, open on Past when nothing is upcoming.
  const when: When =
    picked ??
    (split.upcoming.length === 0 && split.past.length ? "past" : "upcoming");
  const list = split[when];
  const loading = !api.data && !api.error;

  // Wait for the teams too: they sit above the list and would push it down.
  if (loading || (!teamsApi.data && !teamsApi.error))
    return (
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="og-skel h-[116px]" />
        ))}
      </div>
    );

  return (
    <>
      {teams.length > 0 && (
        <section aria-labelledby="my-teams-h" className="mb-8 max-md:mb-4">
          <h2
            id="my-teams-h"
            className="mb-3 flex items-center gap-2 text-sm font-semibold"
          >
            <Users className="size-4" aria-hidden /> My teams
          </h2>
          <TeamList teams={teams} />
        </section>
      )}
      <div className="mb-5 flex items-center justify-between gap-3 max-md:mb-3">
        <p className="og-sub">
          {api.data
            ? `${rows.length} registration${rows.length === 1 ? "" : "s"}`
            : " "}
        </p>
        <div className="og-seg" role="group" aria-label="Show">
          {(["upcoming", "past"] as When[]).map((w) => (
            <button
              key={w}
              type="button"
              aria-pressed={when === w}
              onClick={() => setPicked(w)}
            >
              {w === "upcoming" ? "Upcoming" : "Past"} · {split[w].length}
            </button>
          ))}
        </div>
      </div>

      {api.error && (
        <p role="alert" className="og-note og-note--err mb-4">
          {api.error}
          <button
            type="button"
            onClick={api.reload}
            className="ml-auto underline"
          >
            Retry
          </button>
        </p>
      )}

      <div className="grid grid-cols-1 items-start gap-5 max-md:gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((r) => (
          <Registration
            key={r.id}
            r={r}
            past={when === "past"}
            onChanged={api.reload}
          />
        ))}
      </div>

      {api.data && list.length === 0 && (
        <EmptyCard
          Icon={Ticket}
          title={
            when === "upcoming"
              ? "No upcoming registrations"
              : "No past events yet"
          }
          text={
            when === "upcoming"
              ? "Register for an event and your pass lands here."
              : "Events you registered for will collect here."
          }
          action={
            when === "upcoming" && (
              <Link href="/events" className="og-btn">
                Find events
              </Link>
            )
          }
        />
      )}
    </>
  );
}

/** One ticket with its registration details, entry pass and cancel. */
function Registration({
  r,
  past,
  onChanged,
}: {
  r: MyRegistrationRow;
  past: boolean;
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const start = r.event.start_datetime
    ? new Date(r.event.start_datetime)
    : null;

  const cancel = async () => {
    if (!confirm(`Cancel your registration for ${r.event.name}?`)) return;
    setBusy(true);
    setError(null);
    const res = await send(`/api/events/${r.event_id}/registration`, "DELETE");
    setBusy(false);
    if (!res.ok) return setError(res.error ?? "Could not cancel.");
    onChanged();
  };

  return (
    <article aria-label={r.event.name} className="og-paper min-w-0 p-3">
      <Link href={`/events/${r.event.id}`} className="st-ticket">
        <span className="st-ticket-stub" aria-hidden>
          <span>{r.event.name}</span>
        </span>
        <span className="st-ticket-body">
          <span className="flex items-start justify-between gap-2">
            <h3>{r.event.name}</h3>
            {statusPill(r)}
          </span>
          <ul>
            <li>
              <CalendarDays className="size-3 shrink-0" aria-hidden />
              <span>
                {shortRange(r.event.start_datetime, r.event.end_datetime)}
              </span>
            </li>
            {start && (
              <li>
                <Clock className="size-3 shrink-0" aria-hidden />
                <span>From {timeFmt.format(start)}</span>
              </li>
            )}
            {(r.event.venue || r.event.club) && (
              <li>
                <MapPin className="size-3 shrink-0" aria-hidden />
                <span>{r.event.venue || r.event.club}</span>
              </li>
            )}
          </ul>
        </span>
      </Link>
      <div className="px-1 pt-3">
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-xs max-md:gap-y-1.5 max-md:text-[13px]">
          <Row label="Registration ID">
            <span className="font-mono" title={r.id}>
              {r.id.slice(0, 8).toUpperCase()}
            </span>
          </Row>
          {r.registered_at && (
            <Row label="Registered">
              {dateTimeFmt.format(new Date(r.registered_at))}
            </Row>
          )}
          {r.pass && <Row label="Pass">{r.pass}</Row>}
          {r.team && (
            <Row label="Team">
              <Link
                href={`/events/${r.event_id}#team`}
                className="underline underline-offset-2 max-md:py-2"
              >
                {r.team.name}
              </Link>{" "}
              · {r.team.members} member{r.team.members === 1 ? "" : "s"}
            </Row>
          )}
          {!past && r.event.meeting_link && (
            <Row label="Join online">
              <a
                href={r.event.meeting_link}
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-2 max-md:py-2"
              >
                Open the meeting
              </a>
            </Row>
          )}
          {r.checked_in_at && (
            <Row label="Checked in">
              {dateTimeFmt.format(new Date(r.checked_in_at))}
            </Row>
          )}
          {!past && !r.team && !r.event.cancelled && (
            <Row label="Cancelling">
              {r.cancellation.ok
                ? r.cancellation.until
                  ? `Until ${dateTimeFmt.format(new Date(r.cancellation.until))}`
                  : "Allowed"
                : r.cancellation.reason}
            </Row>
          )}
        </dl>

        {!past && r.status === "confirmed" && !r.event.cancelled && (
          <CheckinPass eventId={r.event_id} eventName={r.event.name} />
        )}
        {past && r.checked_in_at && !r.feedback_given && (
          <Link
            href={`/events/${r.event_id}#feedback`}
            className="og-ghost mt-3 w-full justify-center"
          >
            Give feedback
          </Link>
        )}
        {!past && !r.team && !r.event.cancelled && r.cancellation.ok && (
          <button
            type="button"
            onClick={cancel}
            disabled={busy}
            className="mt-2 w-full py-2 text-xs text-[var(--og-muted)] underline-offset-2 hover:underline max-md:mt-1 max-md:min-h-11 max-md:text-[13px]"
          >
            {busy ? "Cancelling…" : "Cancel registration"}
          </button>
        )}
        {error && (
          <p role="alert" className="og-note og-note--err mt-2">
            {error}
          </p>
        )}
      </div>
    </article>
  );
}

function Row({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <>
      <dt className="text-[var(--og-muted)]">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </>
  );
}
