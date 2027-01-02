"use client";

import { useMemo, useState } from "react";
import {
  ArrowUpCircle,
  Check,
  Download,
  ListFilter,
  Mail,
  Search,
  X,
} from "lucide-react";
import type { EventLedger, Registration } from "./useEventLedger";
import { formatINR, formatStamp } from "./format";
import { StatusPill } from "./StatusPill";
import { stackLabels } from "@/lib/stack-labels";

type List = "attendees" | "waitlist";
type Filter = "all" | "pending" | "approved" | "rejected";

const FILTER_LABEL: Record<Filter, string> = {
  all: "All",
  pending: "Pending",
  approved: "Active",
  rejected: "Cancelled",
};

function toCsv(rows: Registration[]) {
  const esc = (v: string | number) => {
    const s = String(v);
    // Quote, and defuse spreadsheet formulas (=, +, -, @).
    const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const head = [
    "Name",
    "Roll No",
    "Department",
    "Branch",
    "Year",
    "Section",
    "Phone",
    "Email",
    "Registered at",
    "Ticket",
    "Amount (INR)",
    "Status",
  ];
  const body = rows.map((r) =>
    [
      r.name,
      r.roll_no ?? "",
      r.department ?? "",
      r.branch ?? "",
      r.year_of_study ?? "",
      r.section ?? "",
      r.phone ?? "",
      r.email,
      new Date(r.registration_date).toISOString(),
      r.ticketName ?? "",
      r.amount,
      r.pass_type === "waitlist" ? "waitlist" : r.registration_status,
    ]
      .map(esc)
      .join(",")
  );
  return [head.map(esc).join(","), ...body].join("\n");
}

export function ParticipantsSection({
  ledger,
  eventName,
}: {
  ledger: EventLedger;
  eventName: string;
}) {
  const { registrations, loading, setStatus } = ledger;
  const [list, setList] = useState<List>("attendees");
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return registrations.filter((r) => {
      const onWait = r.pass_type === "waitlist";
      if (list === "waitlist" ? !onWait : onWait) return false;
      if (filter !== "all" && r.registration_status !== filter) return false;
      return (
        !q ||
        r.name.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        (r.roll_no ?? "").toLowerCase().includes(q)
      );
    });
  }, [registrations, list, filter, query]);

  const counts = useMemo(
    () => ({
      attendees: registrations.filter((r) => r.pass_type !== "waitlist").length,
      waitlist: registrations.filter((r) => r.pass_type === "waitlist").length,
    }),
    [registrations]
  );

  const visibleSelected = rows.filter((r) => selected.has(r.id));
  const allChecked = rows.length > 0 && visibleSelected.length === rows.length;

  const switchList = (l: List) => {
    setList(l);
    setSelected(new Set());
    setFilter("all");
  };

  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const toggleAll = () =>
    setSelected(allChecked ? new Set() : new Set(rows.map((r) => r.id)));

  const run = async (ids: string[], patch: Parameters<typeof setStatus>[1]) => {
    setBusy(true);
    const ok = await setStatus(ids, patch);
    setBusy(false);
    if (ok) setSelected(new Set());
  };

  const confirm = (ids: string[]) =>
    run(ids, { registration_status: "approved" });
  const cancel = (ids: string[]) => {
    if (
      !window.confirm(
        ids.length === 1
          ? "Cancel this registration?"
          : `Cancel ${ids.length} registrations?`
      )
    )
      return;
    run(ids, { registration_status: "rejected" });
  };
  const promote = (ids: string[]) =>
    run(ids, { pass_type: "general", registration_status: "approved" });

  const download = () => {
    const data = visibleSelected.length ? visibleSelected : rows;
    const blob = new Blob([toCsv(data)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${eventName.replace(/[^\w-]+/g, "-").toLowerCase()}-${list}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const ids = visibleSelected.map((r) => r.id);

  return (
    <section
      className="og-glass og-rise p-3 sm:p-4"
      aria-labelledby="og-people"
    >
      {/* Toolbar */}
      <div className="mb-3 flex flex-wrap items-center gap-3 px-1">
        <h2 id="og-people" className="og-h2 mr-auto">
          {list === "attendees" ? "All Participants" : "Waitlist"}
        </h2>
        <div className="og-seg" role="group" aria-label="List">
          {(["attendees", "waitlist"] as List[]).map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={list === l}
              onClick={() => switchList(l)}
            >
              {l === "attendees" ? "Attendees" : "Waitlist"} · {counts[l]}
            </button>
          ))}
        </div>
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2 px-1">
        <label className="og-search w-full sm:w-56">
          <span className="sr-only">Search participants</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, email or roll no"
          />
          <Search className="size-3.5" aria-hidden />
        </label>
        <label className="relative inline-flex items-center max-sm:flex-1">
          <span className="sr-only">Filter by status</span>
          <ListFilter
            className="pointer-events-none absolute left-2.5 size-3.5 text-[var(--og-paper-muted)]"
            aria-hidden
          />
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value as Filter)}
            className="h-[30px] rounded-lg border border-[var(--og-paper-line)] bg-[var(--og-paper)] pl-8 pr-3 text-xs text-[var(--og-paper-text)]"
          >
            {(Object.keys(FILTER_LABEL) as Filter[]).map((f) => (
              <option key={f} value={f}>
                {FILTER_LABEL[f]}
              </option>
            ))}
          </select>
        </label>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {ids.length > 0 && (
            <>
              <span className="og-sub">{ids.length} selected</span>
              {list === "waitlist" ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => promote(ids)}
                  className="og-ghost h-[30px] text-xs"
                >
                  <ArrowUpCircle className="size-3.5" aria-hidden /> Move to
                  attendees
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => confirm(ids)}
                    className="og-ghost h-[30px] text-xs"
                  >
                    <Check className="size-3.5" aria-hidden /> Confirm
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => cancel(ids)}
                    className="og-ghost h-[30px] text-xs"
                  >
                    <X className="size-3.5" aria-hidden /> Cancel
                  </button>
                </>
              )}
            </>
          )}
          <button
            type="button"
            onClick={download}
            disabled={rows.length === 0}
            className="og-btn og-btn--sm"
          >
            <Download className="size-3.5" aria-hidden />
            Download
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="og-paper max-h-[64dvh] min-h-[360px] overflow-auto">
        <table
          className="og-table tbl-stack tbl-act tbl-check"
          style={stackLabels([
            "",
            "Name",
            "Email",
            "Registered at",
            "Amount",
            "Ticket status",
            "Quick actions",
          ])}
        >
          <thead>
            <tr>
              <th scope="col" className="w-10">
                <input
                  type="checkbox"
                  className="og-check"
                  checked={allChecked}
                  onChange={toggleAll}
                  aria-label="Select all"
                  disabled={rows.length === 0}
                />
              </th>
              <th scope="col">Name</th>
              <th scope="col">Email</th>
              <th scope="col">Registered at</th>
              <th scope="col" className="num">
                Amount
              </th>
              <th scope="col">Ticket status</th>
              <th scope="col" className="text-right">
                Quick actions
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} aria-selected={selected.has(r.id)}>
                <td>
                  <input
                    type="checkbox"
                    className="og-check"
                    checked={selected.has(r.id)}
                    onChange={() => toggle(r.id)}
                    aria-label={`Select ${r.name}`}
                  />
                </td>
                <td className="max-w-[180px] font-medium">
                  <span className="block truncate">{r.name}</span>
                  {(r.roll_no || r.branch) && (
                    <span className="block truncate text-xs font-normal text-[var(--og-paper-muted)]">
                      {[
                        r.roll_no,
                        r.department ?? r.branch,
                        r.year_of_study && `Y${r.year_of_study}`,
                        r.section && `Sec ${r.section}`,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  )}
                </td>
                <td className="max-w-[220px] truncate text-[var(--og-paper-muted)]">
                  {r.email}
                </td>
                <td className="whitespace-nowrap">
                  {formatStamp(r.registration_date)}
                </td>
                <td className="num">
                  {formatINR(r.amount)}
                  {r.ticketName && (
                    <span className="block text-[10px] text-[var(--og-paper-muted)]">
                      {r.ticketName}
                    </span>
                  )}
                </td>
                <td>
                  <StatusPill reg={r} />
                </td>
                <td className="whitespace-nowrap text-right">
                  {list === "waitlist" ? (
                    <button
                      type="button"
                      className="og-icon-btn"
                      disabled={busy}
                      onClick={() => promote([r.id])}
                      aria-label={`Move ${r.name} to attendees`}
                      title="Move to attendees"
                    >
                      <ArrowUpCircle className="size-4" aria-hidden />
                    </button>
                  ) : (
                    <>
                      {r.registration_status !== "approved" && (
                        <button
                          type="button"
                          className="og-icon-btn"
                          disabled={busy}
                          onClick={() => confirm([r.id])}
                          aria-label={`Confirm ${r.name}`}
                          title="Confirm"
                        >
                          <Check className="size-4" aria-hidden />
                        </button>
                      )}
                      {r.registration_status !== "rejected" && (
                        <button
                          type="button"
                          className="og-icon-btn"
                          disabled={busy}
                          onClick={() => cancel([r.id])}
                          aria-label={`Cancel ${r.name}`}
                          title="Cancel"
                        >
                          <X className="size-4" aria-hidden />
                        </button>
                      )}
                    </>
                  )}
                  <a
                    href={`mailto:${r.email}`}
                    className="og-icon-btn"
                    aria-label={`Email ${r.name}`}
                    title="Email"
                  >
                    <Mail className="size-4" aria-hidden />
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && (
          <p className="py-16 text-center text-xs text-[var(--og-paper-muted)]">
            {loading
              ? "Loading…"
              : query || filter !== "all"
                ? "No one matches these filters."
                : list === "waitlist"
                  ? "Nobody on the waitlist."
                  : "No registrations yet."}
          </p>
        )}
      </div>
    </section>
  );
}
