"use client";

import Link from "next/link";
import { useApi } from "@/components/admin/kit";
import { clubHref } from "@/components/discover/types";
import { useShellRole } from "@/components/shell/useShellRole";
import {
  APPLICATION_STATUS,
  type ApplicationStatus,
} from "@/lib/student/schemas";

type Mine = {
  following: { club_id: string; name: string }[];
  member_of: { club_id: string; name: string; role: string }[];
  applications: {
    id: string;
    name: string;
    status: ApplicationStatus;
    review_note: string | null;
  }[];
};
const ROLE: Record<string, string> = {
  president: "President",
  lead: "Club lead",
  core: "Core team",
  member: "Member",
};

/** The student's own clubs and applications, above the directory. */
export function MyClubs() {
  const student = useShellRole() === "student";
  const { data } = useApi<Mine>(student ? "/api/me/clubs" : null);
  if (!data) return null;
  const joined = new Set(data.member_of.map((m) => m.club_id));
  const rows = [
    ...data.member_of.map((m) => ({
      key: `m-${m.club_id}`,
      name: m.name,
      tag: ROLE[m.role] ?? "Member",
      note: null as string | null,
    })),
    ...data.applications
      .filter((a) => a.status !== "accepted" && a.status !== "withdrawn")
      .slice(0, 5)
      .map((a) => ({
        key: `a-${a.id}`,
        name: a.name,
        tag: `Application: ${APPLICATION_STATUS[a.status].toLowerCase()}`,
        note: a.review_note,
      })),
    ...data.following
      .filter((f) => !joined.has(f.club_id))
      .map((f) => ({
        key: `f-${f.club_id}`,
        name: f.name,
        tag: "Following",
        note: null,
      })),
  ];
  if (!rows.length) return null;
  return (
    <section aria-labelledby="my-clubs-h">
      <h2 id="my-clubs-h" className="text-lg font-semibold">
        Your clubs
      </h2>
      <ul className="mt-2 grid grid-cols-[minmax(0,1fr)] gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map((r) => (
          <li
            key={r.key}
            className="border-b border-[var(--dz-border)] py-2.5 text-sm max-md:py-0.5"
          >
            <Link
              href={clubHref(r.name)}
              className="flex items-baseline justify-between gap-3 hover:underline max-md:min-h-11 max-md:items-center"
            >
              <span className="min-w-0 truncate font-medium">{r.name}</span>
              <span className="shrink-0 text-xs text-[var(--dz-muted)]">
                {r.tag}
              </span>
            </Link>
            {r.note && (
              <p className="mt-0.5 text-xs text-[var(--dz-muted)] max-md:mb-2">
                {r.note}
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
