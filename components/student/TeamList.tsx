import { useState } from "react";
import Link from "next/link";
import { Crown } from "lucide-react";
import type { MyTeam } from "@/types/api";

/** The student's teams; each opens the team on its event page. */
export function TeamList({ teams }: { teams: MyTeam[] }) {
  const [now] = useState(() => Date.now());
  return (
    <ul className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(min(100%,max(240px,34%)),1fr))]">
      {teams.map((t) => {
        // Once the event starts the team is final: nobody is "needed".
        const open = !t.start_datetime || Date.parse(t.start_datetime) > now;
        const short = open ? (t.team_min ?? 1) - t.members : 0;
        return (
          <li key={t.team_id}>
            <Link
              href={`/events/${t.event_id}#team`}
              className="st-dash block p-4 hover:border-[var(--og-line-strong)]"
            >
              <span className="flex items-center gap-2 font-semibold">
                {t.team_name}
                {t.role === "leader" && (
                  <Crown
                    className="size-3.5 text-[var(--og-warn-text,#b45309)]"
                    aria-label="You lead this team"
                  />
                )}
                <span
                  className={`og-pill ml-auto ${short > 0 ? "og-pill--warn" : "og-pill--ok"}`}
                >
                  {short > 0
                    ? `Need ${short} more`
                    : `${t.members} member${t.members === 1 ? "" : "s"}`}
                </span>
              </span>
              <span className="og-sub mt-1 block truncate text-xs">
                {t.event_name}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
