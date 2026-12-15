import Link from "next/link";
import { Crown } from "lucide-react";
import type { MyTeam } from "@/app/api/me/teams/route";

/** The student's teams; each opens the team on its event page. */
export function TeamList({ teams }: { teams: MyTeam[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {teams.map((t) => {
        const short = (t.team_min ?? 1) - t.members;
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
                  {short > 0 ? `Need ${short} more` : `${t.members} members`}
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
