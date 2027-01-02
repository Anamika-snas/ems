"use client";

import { useEffect } from "react";
import { Trophy } from "lucide-react";
import type { Winner } from "@/types/api";
import { useSessionState } from "@/lib/session-state";

const PLACE = ["1st", "2nd", "3rd"];
const placeLabel = (p: number) => PLACE[p - 1] ?? `${p}th`;

/**
 * Public winners list for an event, once the club has declared them.
 * Shows names, prize and team only — never roll numbers. Renders nothing
 * until there are winners.
 */
export function EventWinners({ eventId }: { eventId: string }) {
  const [winners, setWinners] = useSessionState<Winner[]>(
    `winners:${eventId}`,
    []
  );

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/events/${eventId}/winners`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((body) => {
        if (!cancelled && body?.data?.winners) setWinners(body.data.winners);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [eventId, setWinners]);

  if (!winners.length) return null;

  // Group by place; inside a place, group team members together.
  const places = new Map<number, Winner[]>();
  for (const w of winners) {
    places.set(w.position, [...(places.get(w.position) ?? []), w]);
  }

  return (
    <section className="mt-20 max-md:mt-8" aria-labelledby="winners-h">
      <h2 id="winners-h" className="st-display inline-flex items-center gap-3">
        <Trophy className="size-7" aria-hidden /> Winners
      </h2>
      <ol className="mt-6 grid gap-3 max-md:mt-4 sm:grid-cols-2 lg:grid-cols-3">
        {[...places.entries()].map(([pos, list]) => {
          const prize = list.find((w) => w.prize)?.prize;
          const teams = new Map<string, Winner[]>();
          for (const w of list) {
            const k = w.team_name ?? `solo-${w.id}`;
            teams.set(k, [...(teams.get(k) ?? []), w]);
          }
          return (
            <li key={pos} className="st-dash p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--og-muted)]">
                {placeLabel(pos)}
                {prize ? ` · ${prize}` : ""}
              </p>
              <ul className="mt-2 space-y-2">
                {[...teams.entries()].map(([k, members]) => (
                  <li key={k}>
                    {members[0].team_name && (
                      <p className="text-sm font-semibold">
                        {members[0].team_name}
                      </p>
                    )}
                    <p
                      className={
                        members[0].team_name
                          ? "text-sm text-[var(--og-muted)]"
                          : "text-base font-semibold"
                      }
                    >
                      {members.map((m) => m.name).join(", ")}
                    </p>
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
