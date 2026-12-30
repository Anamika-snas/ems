"use client";

import { useEffect, useMemo, useState } from "react";
import { Crown, Search } from "lucide-react";
import type { TeamsInfo } from "@/types/api";
import { useSessionState } from "@/lib/session-state";

/** Club / admin view of every team registered for a team event. */
export function TeamsSection({ eventId }: { eventId: string }) {
  const [info, setInfo] = useSessionState<TeamsInfo | null>(
    `event-teams:${eventId}`,
    null
  );
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/events/${eventId}/teams`, { cache: "no-store" })
      .then(async (res) => {
        const json = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (!res.ok) setError(json?.error ?? "Couldn't load teams.");
        else setInfo(json.data as TeamsInfo);
      })
      .catch(() => !cancelled && setError("Couldn't load teams."));
    return () => {
      cancelled = true;
    };
  }, [eventId, setInfo]);

  const teams = useMemo(() => info?.teams ?? [], [info]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return teams;
    return teams.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.members.some(
          (m) =>
            (m.name ?? "").toLowerCase().includes(q) ||
            m.email.toLowerCase().includes(q)
        )
    );
  }, [teams, query]);

  if (error)
    return (
      <p role="alert" className="og-note og-note--err">
        {error}
      </p>
    );
  if (!info) return <div className="og-skel h-72" />;

  const members = teams.reduce((n, t) => n + t.members.length, 0);
  const incomplete = teams.filter((t) => !t.complete).length;

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          ["Teams", teams.length],
          ["Students", members],
          ["Not enough members", incomplete],
        ].map(([k, v]) => (
          <div key={k} className="og-glass p-4">
            <p className="og-label">{k}</p>
            <p className="text-2xl font-semibold tabular-nums">{v}</p>
          </div>
        ))}
      </div>
      <p className="og-sub text-sm">
        Team size{" "}
        {info.team_min === info.team_max
          ? info.team_min
          : `${info.team_min ?? 1}–${info.team_max ?? "?"}`}
        . Students form teams on the event page with an invite code; each member
        is checked for year and branch when they join.
      </p>

      <label className="og-search block max-w-sm">
        <span className="sr-only">Search teams</span>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search teams or members"
        />
        <Search className="size-3.5" aria-hidden />
      </label>

      {shown.length === 0 ? (
        <p className="og-sub">
          {teams.length ? "No team matches." : "No teams yet."}
        </p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {shown.map((t) => (
            <li key={t.id} className="og-glass p-4">
              <div className="flex items-center gap-2">
                <p className="flex-1 truncate font-semibold">{t.name}</p>
                <span
                  className={`og-pill ${t.complete ? "og-pill--ok" : "og-pill--warn"}`}
                >
                  {t.complete
                    ? `${t.members.length} members`
                    : `${t.members.length} of ${info.team_min ?? 1}+`}
                </span>
              </div>
              <ul className="mt-3 space-y-1.5 text-sm">
                {t.members.map((m) => (
                  <li key={m.email} className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate">
                      {m.name || m.email}
                      {m.role === "leader" && (
                        <Crown
                          className="ml-1 inline size-3.5 text-[var(--og-warn-text,#b45309)]"
                          aria-label="Leader"
                        />
                      )}
                    </span>
                    <span className="og-sub shrink-0 text-xs">
                      {[
                        m.roll_no?.toUpperCase(),
                        m.branch,
                        m.year_of_study && `Y${m.year_of_study}`,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
