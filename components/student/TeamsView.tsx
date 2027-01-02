"use client";

import Link from "next/link";
import { useState } from "react";
import type { MyInvite, MyTeam } from "@/types/api";
import type { ExploreEvent } from "@/types/api";
import { send, useApi } from "@/components/admin/kit";
import { shortRange } from "@/components/organizer/format";
import { CalendarSearch, UsersRound } from "lucide-react";
import { EmptyCard, Panel } from "@/components/shell/Page";
import { TeamList } from "./TeamList";

/** Invitations, the student's teams, and team events still open. */
export function TeamsView() {
  const mine = useApi<{ teams: MyTeam[]; invites: MyInvite[] }>(
    "/api/me/teams"
  );
  const explore = useApi<{ events: ExploreEvent[] }>("/api/events/explore");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const teams = mine.data?.teams ?? [];
  const invites = mine.data?.invites ?? [];
  const inTeam = new Set(teams.map((t) => t.event_id));
  const open = (explore.data?.events ?? []).filter(
    (e) =>
      e.participation === "team" &&
      e.can_register &&
      !e.registered &&
      !inTeam.has(e.id)
  );

  const decline = async (i: MyInvite) => {
    setBusy(true);
    setError(null);
    const res = await send(`/api/events/${i.event_id}/invites`, "PATCH", {
      id: i.id,
      action: "decline",
    });
    setBusy(false);
    if (!res.ok) return setError(res.error ?? "Try again.");
    void mine.reload();
  };

  return (
    <div className="grid items-stretch gap-4 lg:grid-cols-12">
      {(mine.error || error) && (
        <p role="alert" className="og-note og-note--err lg:col-span-12">
          {mine.error || error}
          {mine.error && (
            <button
              type="button"
              onClick={mine.reload}
              className="ml-auto underline"
            >
              Retry
            </button>
          )}
        </p>
      )}

      {invites.length > 0 && (
        <Panel
          title="Invitations"
          count={invites.length}
          className="lg:col-span-12"
        >
          <ul className="divide-y divide-[var(--og-line)]">
            {invites.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-3 py-3">
                <span className="min-w-0 flex-1 max-sm:basis-full">
                  <strong>{i.team_name}</strong>
                  <span className="og-sub block text-xs">{i.event_name}</span>
                </span>
                {/* Joining may need the event's own questions answered. */}
                <Link
                  href={`/events/${i.event_id}#team`}
                  className="og-btn og-btn--sm"
                >
                  View and accept
                </Link>
                <button
                  type="button"
                  className="og-ghost h-8 text-xs"
                  disabled={busy}
                  onClick={() => decline(i)}
                >
                  Decline
                </button>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel title="My teams" className="lg:col-span-4">
        {!mine.data && !mine.error ? (
          <div className="og-skel h-20" />
        ) : teams.length ? (
          <TeamList teams={teams} />
        ) : (
          !mine.error && (
            <EmptyCard
              bare
              Icon={UsersRound}
              title="You aren't in a team yet"
              text="Pick a team event to create one or join with a code."
            />
          )
        )}
      </Panel>

      <Panel title="Team events open now" className="lg:col-span-8">
        {explore.error ? (
          <p role="alert" className="og-note og-note--err">
            {explore.error}
            <button
              type="button"
              onClick={explore.reload}
              className="ml-auto underline"
            >
              Retry
            </button>
          </p>
        ) : !explore.data ? (
          <div className="og-skel h-20" />
        ) : open.length ? (
          <ul className="divide-y divide-[var(--og-line)]">
            {open.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-3 py-3">
                <span className="min-w-0 flex-1 max-sm:basis-full">
                  <strong>{e.name}</strong>
                  <span className="og-sub block text-xs">
                    {[
                      shortRange(e.start_datetime, e.end_datetime),
                      e.club?.name,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                <Link
                  href={`/events/${e.id}#team`}
                  className="og-ghost h-8 text-xs"
                >
                  Create or join a team
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyCard
            bare
            Icon={CalendarSearch}
            title="No open team events"
            text="No team events are taking registrations."
          />
        )}
      </Panel>
    </div>
  );
}
