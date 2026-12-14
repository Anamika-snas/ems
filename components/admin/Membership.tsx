"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import type { AdminClub } from "@/app/api/admin/clubs/route";
import {
  selectFit,
  Alert,
  Loading,
  NeedsMigration,
  Pill,
  Stats,
  Table,
  day,
  inputCls,
  num,
  selectCls,
  send,
  useApi,
} from "./kit";

type Member = {
  id: string;
  name: string | null;
  email: string;
  roll_no: string | null;
  branch: string | null;
  year_of_study: number | null;
  role: "member" | "core" | "lead" | "president";
  joined_at: string;
};

const ROLE_LABEL = {
  member: "Member",
  core: "Core team",
  lead: "Club lead",
  president: "President",
};

/** Pick a club, see its members, name the president and club leads. */
export function Membership() {
  const router = useRouter();
  const clubId = useSearchParams().get("club") ?? "";
  const clubs = useApi<{ clubs: AdminClub[] }>("/api/admin/clubs");
  const members = useApi<{ available: boolean; members: Member[] }>(
    clubId ? `/api/club/members?clubId=${clubId}` : null
  );
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const list = useMemo(() => {
    const n = q.trim().toLowerCase();
    const order = { president: 0, lead: 1, core: 2, member: 3 };
    return (members.data?.members ?? [])
      .filter(
        (m) =>
          !n ||
          [m.name, m.email, m.roll_no, m.branch].some(
            (v) => v && String(v).toLowerCase().includes(n)
          )
      )
      .sort(
        (a, b) =>
          order[a.role] - order[b.role] ||
          (a.name ?? "").localeCompare(b.name ?? "")
      );
  }, [members.data, q]);

  if (clubs.error) return <Alert>{clubs.error}</Alert>;
  if (!clubs.data) return <Loading />;
  const club = clubs.data.clubs.find((c) => c.id === clubId);

  const setRole = async (m: Member, role: Member["role"]) => {
    if (
      role === "president" &&
      !window.confirm(
        `Make ${m.name || m.email} president? The current president becomes a club lead.`
      )
    )
      return;
    setBusy(m.id);
    setErr(null);
    const r = await send(`/api/club/members?clubId=${clubId}`, "PATCH", {
      id: m.id,
      role,
    });
    setBusy(null);
    if (!r.ok) return setErr(r.error ?? "Could not change the role.");
    void members.reload();
  };

  const remove = async (m: Member) => {
    if (
      !window.confirm(
        `Remove ${m.name || m.email} from ${club?.name}? They can join again.`
      )
    )
      return;
    setBusy(m.id);
    const r = await send(
      `/api/club/members?clubId=${clubId}&id=${m.id}`,
      "DELETE"
    );
    setBusy(null);
    if (!r.ok) return setErr(r.error ?? "Could not remove.");
    void members.reload();
  };

  return (
    <div className="flex flex-col gap-5">
      <label className="grid max-w-sm gap-1 text-sm">
        <span className="text-xs text-[var(--dz-muted)]">Club</span>
        <select
          value={clubId}
          onChange={(e) =>
            router.push(
              `/admin?tab=membership${e.target.value ? `&club=${e.target.value}` : ""}`
            )
          }
          className={selectCls}
        >
          <option value="">Pick a club…</option>
          {clubs.data.clubs.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.members})
            </option>
          ))}
        </select>
      </label>

      {!clubId ? (
        <Table
          head={["Club", "Members", "President & leads"]}
          isEmpty={!clubs.data.clubs.length}
        >
          {[...clubs.data.clubs]
            .sort((a, b) => b.members - a.members)
            .map((c) => (
              <tr
                key={c.id}
                className="cursor-pointer hover:bg-[var(--dz-surface-1)]"
                onClick={() =>
                  router.push(`/admin?tab=membership&club=${c.id}`)
                }
              >
                <td className="font-medium text-[var(--dz-text)]">{c.name}</td>
                <td className="tabular-nums">{num(c.members)}</td>
                <td className="text-xs text-[var(--dz-muted)]">
                  {c.leads.map((l) => l.name || l.email).join(", ") || "—"}
                </td>
              </tr>
            ))}
        </Table>
      ) : members.error ? (
        <Alert>{members.error}</Alert>
      ) : !members.data ? (
        <Loading />
      ) : !members.data.available ? (
        <NeedsMigration file="20261215000000_club_members.sql" />
      ) : (
        <>
          <Stats
            items={[
              { label: "Members", value: num(members.data.members.length) },
              {
                label: "President",
                value:
                  members.data.members.find((m) => m.role === "president")
                    ?.name ?? "—",
              },
              {
                label: "Club leads",
                value: num(
                  members.data.members.filter((m) => m.role === "lead").length
                ),
              },
              {
                label: "Core team",
                value: num(
                  members.data.members.filter((m) => m.role === "core").length
                ),
              },
            ]}
          />
          <label className="relative max-w-xs">
            <span className="sr-only">Search members</span>
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-[var(--dz-muted)]"
              aria-hidden
            />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Name, roll number, branch"
              className={`${inputCls} pl-8`}
            />
          </label>
          {err && <Alert>{err}</Alert>}
          <Table
            head={[
              "Student",
              "Roll number",
              "Branch / year",
              "Joined",
              "Role",
              "",
            ]}
            isEmpty={!list.length}
            empty="No members yet."
          >
            {list.map((m) => (
              <tr key={m.id} aria-busy={busy === m.id}>
                <td>
                  <p className="font-medium text-[var(--dz-text)]">
                    {m.name || "—"}
                  </p>
                  <p className="text-xs text-[var(--dz-muted)]">{m.email}</p>
                </td>
                <td className="font-mono text-xs">{m.roll_no ?? "—"}</td>
                <td className="text-[var(--dz-muted)]">
                  {m.branch ?? "—"}
                  {m.year_of_study ? ` · Year ${m.year_of_study}` : ""}
                </td>
                <td className="text-[var(--dz-muted)]">{day(m.joined_at)}</td>
                <td>
                  <select
                    aria-label={`Role of ${m.name ?? m.email}`}
                    value={m.role}
                    disabled={busy === m.id}
                    onChange={(e) =>
                      setRole(m, e.target.value as Member["role"])
                    }
                    className={selectFit}
                  >
                    {Object.entries(ROLE_LABEL).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="text-right">
                  <button
                    type="button"
                    onClick={() => remove(m)}
                    disabled={busy === m.id}
                    className="text-xs text-[var(--dz-err)] hover:underline"
                  >
                    Remove
                  </button>
                </td>
              </tr>
            ))}
          </Table>
          <p className="text-xs text-[var(--dz-muted)]">
            <Pill tone="info">Note</Pill> Club leads and the president are
            titles. The club itself is run from its club login.
          </p>
        </>
      )}
    </div>
  );
}
