"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, Search, Trash2 } from "lucide-react";
import { clubApi, shortDate } from "@/components/club/clubApi";
import { Page } from "@/components/shell/Page";
import { Recruitment } from "@/components/club/Recruitment";
import { useSessionState } from "@/lib/session-state";
import { stackLabels } from "@/lib/stack-labels";

type Member = {
  id: string;
  name: string | null;
  email: string;
  role: "member" | "core" | "lead" | "president";
  joined_at: string;
  roll_no: string | null;
  branch: string | null;
  year_of_study: number | null;
};

const ROLE_LABEL: Record<Member["role"], string> = {
  president: "President",
  lead: "Club lead",
  core: "Core",
  member: "Member",
};

function csvCell(v: unknown) {
  const s = v == null ? "" : String(v);
  // Quote, and stop spreadsheet formulas from running.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

/** The club's members (accepted applications and earlier joins). */
export default function ClubMembersPage() {
  const [members, setMembers] = useSessionState<Member[] | null>(
    "club:members",
    null
  );
  const [available, setAvailable] = useSessionState(
    "club:members:available",
    true
  );
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [branch, setBranch] = useState("all");
  const [year, setYear] = useState("all");
  const [role, setRole] = useState("all");
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    clubApi<{ available: boolean; members: Member[] }>("/api/club/members")
      .then((d) => {
        setAvailable(d.available);
        setMembers(d.members);
      })
      .catch((e: Error) => setError(e.message));
  }, [setAvailable, setMembers]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(load, [load]);

  const branches = useMemo(
    () =>
      [
        ...new Set((members ?? []).map((m) => m.branch).filter(Boolean)),
      ].sort() as string[],
    [members]
  );
  const years = useMemo(
    () =>
      [
        ...new Set((members ?? []).map((m) => m.year_of_study).filter(Boolean)),
      ].sort() as number[],
    [members]
  );

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (members ?? []).filter(
      (m) =>
        (branch === "all" || m.branch === branch) &&
        (year === "all" || String(m.year_of_study) === year) &&
        (role === "all" || m.role === role) &&
        (!q ||
          [m.name, m.email, m.roll_no].some((v) =>
            v?.toLowerCase().includes(q)
          ))
    );
  }, [members, query, branch, year, role]);

  const exportCsv = () => {
    const rows = [
      ["Name", "Roll number", "Email", "Branch", "Year", "Role", "Joined"],
      ...shown.map((m) => [
        m.name,
        m.roll_no,
        m.email,
        m.branch,
        m.year_of_study,
        ROLE_LABEL[m.role],
        m.joined_at?.slice(0, 10),
      ]),
    ];
    const blob = new Blob(
      [rows.map((r) => r.map(csvCell).join(",")).join("\n")],
      {
        type: "text/csv;charset=utf-8",
      }
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `club-members-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const setMemberRole = async (m: Member, r: Member["role"]) => {
    if (
      r === "president" &&
      !confirm(
        `Make ${m.name || m.email} president? The current president becomes a club lead.`
      )
    )
      return;
    setBusy(m.id);
    try {
      await clubApi("/api/club/members", {
        method: "PATCH",
        body: JSON.stringify({ id: m.id, role: r }),
      });
      // Only one president: the old one is now a lead (as on the server).
      setMembers(
        (list) =>
          list?.map((x) =>
            x.id === m.id
              ? { ...x, role: r }
              : r === "president" && x.role === "president"
                ? { ...x, role: "lead" }
                : x
          ) ?? null
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update");
    } finally {
      setBusy(null);
    }
  };

  const remove = async (m: Member) => {
    if (!confirm(`Remove ${m.name || m.email} from the club?`)) return;
    setBusy(m.id);
    try {
      await clubApi(`/api/club/members?id=${m.id}`, { method: "DELETE" });
      setMembers((list) => list?.filter((x) => x.id !== m.id) ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not remove");
    } finally {
      setBusy(null);
    }
  };

  return (
    <Page
      title="Members"
      sub="Students in your club. Members get your club notices."
      action={
        <button
          type="button"
          className="og-ghost h-10 px-4"
          onClick={exportCsv}
          disabled={!shown.length}
        >
          <Download className="size-4" aria-hidden />
          Export CSV
        </button>
      }
    >
      {!available ? (
        <div className="og-note og-note--info p-4 text-sm">
          Membership needs a one-time database update (the{" "}
          <code>club_members</code> table). Ask the admin to apply it; this page
          works right after.
        </div>
      ) : (
        <>
          <Recruitment onAccepted={load} />
          <section
            aria-label="Member list"
            className="og-paper min-w-0 overflow-hidden"
          >
            <div className="flex flex-wrap items-center gap-2 border-b border-[var(--og-paper-line)] p-4">
              <label className="og-search w-full max-w-xs [&_input]:h-10 max-sm:max-w-none">
                <span className="sr-only">Search members</span>
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Name, roll number or email"
                />
                <Search className="size-3.5" aria-hidden />
              </label>
              <label>
                <span className="sr-only">Branch</span>
                <select
                  value={branch}
                  onChange={(e) => setBranch(e.target.value)}
                  className="og-input h-10 w-auto"
                >
                  <option value="all">All branches</option>
                  {branches.map((b) => (
                    <option key={b}>{b}</option>
                  ))}
                </select>
              </label>
              <label>
                <span className="sr-only">Year</span>
                <select
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  className="og-input h-10 w-auto"
                >
                  <option value="all">All years</option>
                  {years.map((y) => (
                    <option key={y} value={y}>
                      Year {y}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className="sr-only">Role</span>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="og-input h-10 w-auto"
                >
                  <option value="all">All roles</option>
                  {Object.entries(ROLE_LABEL).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <span className="ml-auto text-sm text-[var(--og-muted)]">
                {members ? `${shown.length} of ${members.length}` : ""}
              </span>
            </div>

            {error && (
              <p
                role="alert"
                className="px-4 pt-3 text-sm text-[var(--og-bad-text)]"
              >
                {error}
              </p>
            )}

            <div className="relative overflow-x-auto">
              <table
                className="og-table w-full min-w-[760px] tbl-stack tbl-act tbl-act-top"
                style={stackLabels([
                  "Name",
                  "Roll number",
                  "Branch",
                  "Year",
                  "Role",
                  "Joined",
                  "",
                ])}
              >
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Roll number</th>
                    <th>Branch</th>
                    <th>Year</th>
                    <th>Role</th>
                    <th>Joined</th>
                    <th>
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {!members ? (
                    <tr>
                      <td colSpan={7} className="h-24 animate-pulse" />
                    </tr>
                  ) : shown.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="py-10 text-center text-[var(--og-paper-muted)]"
                      >
                        {members.length
                          ? "No members match."
                          : "No members yet. Open recruitment so students can apply."}
                      </td>
                    </tr>
                  ) : (
                    shown.map((m) => (
                      <tr key={m.id}>
                        <td>
                          <span className="block font-medium">
                            {m.name || "—"}
                          </span>
                          <span className="block text-xs text-[var(--og-paper-muted)]">
                            {m.email}
                          </span>
                        </td>
                        <td className="font-mono text-xs">
                          {m.roll_no ?? "—"}
                        </td>
                        <td>{m.branch ?? "—"}</td>
                        <td>{m.year_of_study ?? "—"}</td>
                        <td>
                          <select
                            aria-label={`Role of ${m.name || m.email}`}
                            value={m.role}
                            disabled={busy === m.id}
                            onChange={(e) =>
                              setMemberRole(m, e.target.value as Member["role"])
                            }
                            className="og-input h-8 w-auto py-0 text-xs"
                          >
                            {Object.entries(ROLE_LABEL).map(([k, v]) => (
                              <option key={k} value={k}>
                                {v}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="text-xs text-[var(--og-paper-muted)]">
                          {shortDate(m.joined_at)}
                        </td>
                        <td className="text-right">
                          <button
                            type="button"
                            aria-label={`Remove ${m.name || m.email}`}
                            disabled={busy === m.id}
                            onClick={() => remove(m)}
                            className="grid size-8 place-items-center rounded-md text-[var(--og-paper-muted)] max-md:size-11 hover:bg-red-500/10 hover:text-red-300"
                          >
                            <Trash2 className="size-4" aria-hidden />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </Page>
  );
}
