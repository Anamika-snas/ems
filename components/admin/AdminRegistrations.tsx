"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { AdminRegistration } from "@/types/api";
import { CategoryBadge } from "@/components/events/CategoryBadge";
import { useCategories } from "@/components/events/useCategories";
import { formatINR } from "@/components/organizer/format";
import { useSessionState } from "@/lib/session-state";
import { stackLabels } from "@/lib/stack-labels";

const PAGE = 100;
const STATUS: Record<string, string> = {
  approved: "Confirmed",
  pending: "Pending",
  rejected: "Cancelled",
};

function toCsv(rows: AdminRegistration[]) {
  const esc = (v: unknown) => {
    const s = String(v ?? "");
    const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const head = [
    "Event",
    "Club",
    "Category",
    "Name",
    "Roll No",
    "Department",
    "Branch",
    "Year",
    "Section",
    "Phone",
    "Email",
    "Status",
    "Fee (INR)",
    "Registered at",
  ];
  return [
    head.map(esc).join(","),
    ...rows.map((r) =>
      [
        r.event_name,
        r.club_name,
        r.category,
        r.name,
        r.roll_no,
        r.department,
        r.branch,
        r.year_of_study,
        r.section,
        r.phone,
        r.email,
        r.pass_type === "waitlist"
          ? "Waitlist"
          : (STATUS[r.status] ?? r.status),
        r.fee_inr,
        new Date(r.registered_at).toISOString(),
      ]
        .map(esc)
        .join(",")
    ),
  ].join("\n");
}

/** Admin: every registration across all clubs, with filters and export. */
export function AdminRegistrations() {
  const [list, setList] = useSessionState<AdminRegistration[] | null>(
    "admin:registrations",
    null
  );
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [count, setCount] = useState(PAGE);
  const categories = useCategories();

  useEffect(() => {
    fetch("/api/admin/registrations", { cache: "no-store" })
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j?.error ?? "Couldn't load registrations.");
        setList(j.data.registrations);
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [setList]);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (list ?? []).filter(
      (r) =>
        (!category || r.category === category) &&
        (!status ||
          (status === "waitlist"
            ? r.pass_type === "waitlist"
            : r.status === status)) &&
        (!s ||
          [r.name, r.email, r.roll_no, r.event_name, r.club_name]
            .filter(Boolean)
            .some((v) => v!.toLowerCase().includes(s)))
    );
  }, [list, q, category, status]);

  const download = () => {
    const blob = new Blob([toCsv(shown)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `registrations-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  if (error)
    return (
      <p role="alert" className="text-sm text-[var(--dz-err)]">
        {error}
      </p>
    );
  if (!list)
    return (
      <p className="flex items-center gap-2 text-sm text-[var(--dz-muted)]">
        <Loader2 className="size-4 animate-spin" aria-hidden /> Loading…
      </p>
    );

  const sel =
    "h-9 rounded-md border border-[var(--dz-border)] bg-[var(--dz-surface-1)] px-2 text-sm text-[var(--dz-text)]";
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-xs">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-[var(--dz-faint)]"
            aria-hidden
          />
          <Input
            type="search"
            placeholder="Student, roll no, event, club"
            aria-label="Search registrations"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="pl-8"
          />
        </div>
        <select
          aria-label="Category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className={sel}
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
        <select
          aria-label="Status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className={sel}
        >
          <option value="">Any status</option>
          <option value="approved">Confirmed</option>
          <option value="pending">Pending</option>
          <option value="waitlist">Waitlist</option>
          <option value="rejected">Cancelled</option>
        </select>
        <Button
          size="sm"
          variant="outline"
          className="ml-auto"
          onClick={download}
          disabled={!shown.length}
        >
          <Download className="size-4" aria-hidden /> CSV ({shown.length})
        </Button>
      </div>
      <div
        role="region"
        aria-label="Registrations table"
        tabIndex={0}
        className="relative overflow-x-auto rounded-lg border border-[var(--dz-border)]"
      >
        <table
          className="w-full min-w-[860px] text-sm tbl-stack"
          style={stackLabels([
            "Student",
            "Roll · Dept · Year",
            "Event",
            "Club",
            "Fee",
            "Status",
            "When",
          ])}
        >
          <thead>
            <tr className="border-b border-[var(--dz-border)] text-left text-[var(--dz-muted)]">
              <th className="p-3 font-medium">Student</th>
              <th className="p-3 font-medium">Roll · Dept · Year</th>
              <th className="p-3 font-medium">Event</th>
              <th className="p-3 font-medium">Club</th>
              <th className="p-3 font-medium">Fee</th>
              <th className="p-3 font-medium">Status</th>
              <th className="p-3 font-medium">When</th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && (
              <tr>
                <td
                  colSpan={7}
                  className="p-6 text-center text-[var(--dz-muted)]"
                >
                  No registrations match.
                </td>
              </tr>
            )}
            {shown.slice(0, count).map((r) => (
              <tr
                key={r.id}
                className="border-b border-[var(--dz-border)] last:border-0"
              >
                <td className="max-w-[200px] p-3">
                  <div className="truncate font-medium text-[var(--dz-text)]">
                    {r.name}
                  </div>
                  <div className="truncate text-xs text-[var(--dz-faint)]">
                    {r.email}
                  </div>
                </td>
                <td className="p-3 text-xs text-[var(--dz-muted)]">
                  {[
                    r.roll_no,
                    r.department ?? r.branch,
                    r.year_of_study && `Y${r.year_of_study}`,
                    r.section && `Sec ${r.section}`,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "—"}
                </td>
                <td className="max-w-[220px] p-3">
                  <div className="truncate">{r.event_name}</div>
                  <div className="mt-0.5 flex gap-1">
                    <CategoryBadge category={r.category} />
                    {r.team && (
                      <span className="text-xs text-[var(--dz-muted)]">
                        Team
                      </span>
                    )}
                  </div>
                </td>
                <td className="p-3 text-[var(--dz-muted)]">
                  {r.club_name ?? "—"}
                </td>
                <td className="p-3 tabular-nums">
                  {r.fee_inr ? formatINR(r.fee_inr) : "Free"}
                </td>
                <td className="p-3">
                  {r.pass_type === "waitlist"
                    ? "Waitlist"
                    : (STATUS[r.status] ?? r.status)}
                </td>
                <td className="whitespace-nowrap p-3 text-[var(--dz-muted)]">
                  {new Date(r.registered_at).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {shown.length > count && (
        <Button
          variant="outline"
          className="justify-self-center"
          onClick={() => setCount((n) => n + PAGE)}
        >
          Show more
        </Button>
      )}
    </div>
  );
}
