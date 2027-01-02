"use client";

import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { Download, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { inr, semesterLabel } from "@/lib/admin/governance";
import { BUDGET_STATUS_LABEL, EXPENSE_LABEL } from "@/lib/admin/budget";
import {
  inputFit,
  Alert,
  Field,
  Loading,
  NeedsMigration,
  Pill,
  Section,
  SemesterPicker,
  Stats,
  Table,
  currentSemester,
  inputCls,
  send,
  useApi,
  when,
  type Tone,
} from "./kit";

type ClubRow = {
  club_id: string;
  name: string;
  allocated: number;
  note: string | null;
  approved: number;
  pending: number;
  spent: number;
  remaining: number;
};
type HistoryItem = {
  at: string;
  by_name?: string;
  action: string;
  amount?: number | null;
  remarks?: string | null;
};
type Req = {
  id: string;
  club_id: string;
  event_id: string | null;
  category: keyof typeof EXPENSE_LABEL;
  description: string;
  estimate: { item: string; amount: number }[];
  documents: { url: string; name: string }[];
  amount_requested: number;
  amount_approved: number | null;
  status: string;
  remarks: string | null;
  history: HistoryItem[];
  created_at: string;
  clubs: { name: string } | null;
  events: { name: string } | null;
};
type Expense = {
  id: string;
  request_id: string;
  club_id: string;
  description: string;
  amount: number;
  bill_url: string | null;
  spent_on: string | null;
  status: "submitted" | "verified" | "rejected";
  remarks: string | null;
};
type Data = {
  available: boolean;
  semester: string;
  /** Requests waiting in other semesters. */
  elsewhere?: Record<string, number>;
  summary: {
    allocated: number;
    approved: number;
    pending: number;
    pending_count: number;
    spent: number;
    remaining: number;
  };
  clubs: ClubRow[];
  requests: Req[];
  expenses: Expense[];
};

const TONE: Record<string, Tone> = {
  pending: "warn",
  approved: "ok",
  partial: "info",
  rejected: "err",
  withdrawn: "muted",
};

/** CSV of the semester's money, club by club and request by request. */
function exportCsv(d: Data) {
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const rows = [
    [`Financial report · ${semesterLabel(d.semester)}`],
    [],
    [
      "Club",
      "Allocated (INR)",
      "Approved (INR)",
      "Remaining (INR)",
      "Pending (INR)",
      "Bills verified (INR)",
    ],
    ...d.clubs.map((c) => [
      c.name,
      c.allocated,
      c.approved,
      c.remaining,
      c.pending,
      c.spent,
    ]),
    [
      "Total",
      d.summary.allocated,
      d.summary.approved,
      d.summary.remaining,
      d.summary.pending,
      d.summary.spent,
    ],
    [],
    [
      "Requested on",
      "Club",
      "Event",
      "Category",
      "Description",
      "Requested (INR)",
      "Approved (INR)",
      "Status",
      "Remarks",
    ],
    ...d.requests.map((r) => [
      when(r.created_at),
      r.clubs?.name,
      r.events?.name ?? "",
      EXPENSE_LABEL[r.category],
      r.description,
      r.amount_requested,
      r.amount_approved ?? "",
      BUDGET_STATUS_LABEL[r.status],
      r.remarks ?? "",
    ]),
  ];
  const blob = new Blob(
    [`\uFEFF${rows.map((r) => r.map(esc).join(",")).join("\r\n")}`],
    { type: "text/csv" }
  );
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `ems-budget-${d.semester}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

/**
 * Budget & finance for one semester: allocations per club, request
 * decisions (full, partial, reject) that can't overspend an allocation,
 * and bill checks. Totals are in INR.
 */
export function BudgetAdmin() {
  const focus = useSearchParams().get("club");
  const [semester, setSemester] = useState(currentSemester);
  const api = useApi<Data>(`/api/admin/budget?semester=${semester}`);
  const [show, setShow] = useState<"pending" | "all">("pending");
  const [club, setClub] = useState(focus ?? "");

  const reqs = useMemo(
    () =>
      (api.data?.requests ?? []).filter(
        (r) =>
          (show === "all" || r.status === "pending") &&
          (!club || r.club_id === club)
      ),
    [api.data, show, club]
  );

  if (api.error) return <Alert>{api.error}</Alert>;
  if (!api.data) return <Loading />;
  if (!api.data.available)
    return <NeedsMigration file="20261217010000_admin_operations.sql" />;
  const d = api.data;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center gap-3">
        <SemesterPicker value={semester} onChange={setSemester} />
        <Button variant="outline" size="sm" onClick={() => exportCsv(d)}>
          <Download className="size-4" aria-hidden /> Semester report (CSV)
        </Button>
      </div>
      {Object.entries(d.elsewhere ?? {}).map(([key, n]) => (
        <p key={key} role="status" className="text-sm text-[var(--dz-warn)]">
          {n} {n === 1 ? "request is" : "requests are"} waiting in{" "}
          {semesterLabel(key)}.{" "}
          <button
            type="button"
            className="underline"
            onClick={() => setSemester(key)}
          >
            Show
          </button>
        </p>
      ))}
      <Stats
        items={[
          { label: "Allocated", value: inr(d.summary.allocated) },
          { label: "Approved", value: inr(d.summary.approved) },
          {
            label: "Remaining",
            value: inr(d.summary.remaining),
            tone: d.summary.remaining < 0 ? "err" : undefined,
          },
          {
            label: "Pending requests",
            value: inr(d.summary.pending),
            sub: `${d.summary.pending_count} requests`,
            tone: d.summary.pending_count ? "warn" : undefined,
          },
          { label: "Bills verified", value: inr(d.summary.spent) },
          {
            label: "Unused approved",
            value: inr(Math.max(0, d.summary.approved - d.summary.spent)),
          },
        ]}
      />

      <Section title="Requests">
        <div className="mb-3 flex flex-wrap gap-2">
          {(["pending", "all"] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={show === s}
              onClick={() => setShow(s)}
              className={`h-8 rounded-md px-3 text-xs ${show === s ? "bg-[var(--dz-surface-3)] text-[var(--dz-text)]" : "text-[var(--dz-muted)] hover:bg-[var(--dz-surface-1)]"}`}
            >
              {s === "pending" ? "Waiting" : "All"}
            </button>
          ))}
          <select
            aria-label="Club"
            value={club}
            onChange={(e) => setClub(e.target.value)}
            className={inputFit}
          >
            <option value="">All clubs</option>
            {d.clubs.map((c) => (
              <option key={c.club_id} value={c.club_id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        {reqs.length === 0 ? (
          <p className="text-sm text-[var(--dz-muted)]">
            No requests {show === "pending" ? "waiting" : "this semester"}.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {reqs.map((r) => (
              <RequestRow
                key={r.id}
                r={r}
                left={d.clubs.find((c) => c.club_id === r.club_id)}
                bills={d.expenses.filter((x) => x.request_id === r.id)}
                onDone={api.reload}
              />
            ))}
          </ul>
        )}
      </Section>

      <Section title="Club allocations">
        <Table
          head={[
            "Club",
            "Allocated",
            "Approved",
            "Remaining",
            "Pending",
            "Bills verified",
            "",
          ]}
          isEmpty={!d.clubs.length}
        >
          {d.clubs.map((c) => (
            <AllocationRow
              key={c.club_id}
              c={c}
              semester={semester}
              onDone={api.reload}
            />
          ))}
        </Table>
      </Section>
    </div>
  );
}

function AllocationRow({
  c,
  semester,
  onDone,
}: {
  c: ClubRow;
  semester: string;
  onDone: () => void;
}) {
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState(String(c.allocated || ""));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const save = async () => {
    setBusy(true);
    setErr(null);
    const r = await send("/api/admin/budget", "PUT", {
      club_id: c.club_id,
      semester,
      allocated: Number(v) || 0,
    });
    setBusy(false);
    if (!r.ok) return setErr(r.error ?? "Could not save.");
    setEdit(false);
    onDone();
  };
  return (
    <tr>
      <td className="font-medium text-[var(--dz-text)]">{c.name}</td>
      <td className="tabular-nums">
        {edit ? (
          <div className="flex flex-col gap-1">
            <input
              aria-label={`Allocation for ${c.name}`}
              type="number"
              min={0}
              step={500}
              value={v}
              onChange={(e) => setV(e.target.value)}
              className={`${inputCls} w-32`}
            />
            {err && <span className="text-xs text-[var(--dz-err)]">{err}</span>}
          </div>
        ) : (
          inr(c.allocated)
        )}
      </td>
      <td className="tabular-nums">{inr(c.approved)}</td>
      <td
        className={`tabular-nums ${c.remaining < 0 ? "text-[var(--dz-err)]" : ""}`}
      >
        {c.allocated ? inr(c.remaining) : "—"}
      </td>
      <td className="tabular-nums text-[var(--dz-muted)]">{inr(c.pending)}</td>
      <td className="tabular-nums">{inr(c.spent)}</td>
      <td className="text-right">
        {edit ? (
          <span className="flex justify-end gap-2">
            <Button size="sm" onClick={save} disabled={busy}>
              {busy ? "Saving…" : "Save"}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setEdit(false)}
              disabled={busy}
            >
              Cancel
            </Button>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => setEdit(true)}
            className="text-xs text-[var(--dz-accent)] hover:underline"
          >
            {c.allocated ? "Change" : "Allocate"}
          </button>
        )}
      </td>
    </tr>
  );
}

function RequestRow({
  r,
  left,
  bills,
  onDone,
}: {
  r: Req;
  left?: ClubRow;
  bills: Expense[];
  onDone: () => void;
}) {
  const [mode, setMode] = useState<null | "approve" | "partial" | "reject">(
    null
  );
  const [amount, setAmount] = useState("");
  const [remarks, setRemarks] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const decide = async () => {
    setBusy(true);
    setErr(null);
    const res = await send("/api/admin/budget", "PATCH", {
      kind: "request",
      id: r.id,
      action: mode,
      ...(mode === "partial" ? { amount: Number(amount) } : {}),
      ...(remarks.trim() ? { remarks: remarks.trim() } : {}),
    });
    setBusy(false);
    if (!res.ok) return setErr(res.error ?? "Could not save.");
    onDone();
  };
  const bill = async (id: string, status: "verified" | "rejected") => {
    const reason =
      status === "rejected"
        ? window.prompt("Why is this bill rejected?")
        : null;
    if (status === "rejected" && !reason) return;
    const res = await send("/api/admin/budget", "PATCH", {
      kind: "expense",
      id,
      status,
      ...(reason ? { remarks: reason } : {}),
    });
    if (!res.ok) return setErr(res.error ?? "Could not update the bill.");
    onDone();
  };

  return (
    <li className="rounded-xl border border-[var(--dz-border)] p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium text-[var(--dz-text)]">
            {r.clubs?.name} · {EXPENSE_LABEL[r.category]}
            {r.events?.name ? (
              <span className="text-[var(--dz-muted)]"> · {r.events.name}</span>
            ) : null}
          </p>
          <p className="text-xs text-[var(--dz-muted)]">
            Requested {when(r.created_at)}
          </p>
        </div>
        <div className="text-right">
          <p className="text-lg font-semibold tabular-nums text-[var(--dz-text)]">
            {inr(r.amount_requested)}
          </p>
          {r.amount_approved !== null && (
            <p className="text-xs text-[var(--dz-ok)]">
              Approved {inr(r.amount_approved)}
            </p>
          )}
          <Pill tone={TONE[r.status]}>{BUDGET_STATUS_LABEL[r.status]}</Pill>
        </div>
      </div>
      <p className="mt-2 whitespace-pre-line text-sm text-[var(--dz-text)]">
        {r.description}
      </p>
      {r.estimate.length > 0 && (
        <table className="mt-3 w-full max-w-md text-sm">
          <tbody>
            {r.estimate.map((x, i) => (
              <tr
                key={i}
                className="border-b border-[var(--dz-border)] last:border-0"
              >
                <td className="py-1 text-[var(--dz-muted)]">{x.item}</td>
                <td className="py-1 text-right tabular-nums">
                  {inr(x.amount)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {r.documents.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {r.documents.map((x) => (
            <a
              key={x.url}
              href={x.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs text-[var(--dz-accent)] hover:underline"
            >
              <FileText className="size-3.5" aria-hidden />{" "}
              {x.name || "Document"}
            </a>
          ))}
        </div>
      )}
      {r.remarks && (
        <p className="mt-2 text-sm text-[var(--dz-muted)]">
          Remarks: {r.remarks}
        </p>
      )}

      {bills.length > 0 && (
        <div className="mt-3 border-t border-[var(--dz-border)] pt-3">
          <p className="mb-1 text-xs font-medium text-[var(--dz-muted)]">
            Bills
          </p>
          <ul className="space-y-1 text-sm">
            {bills.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center gap-x-3">
                <span className="min-w-0 flex-1 text-[var(--dz-text)]">
                  {b.description}
                  {b.bill_url && (
                    <a
                      href={b.bill_url}
                      target="_blank"
                      rel="noreferrer"
                      className="ml-2 text-xs text-[var(--dz-accent)] hover:underline"
                    >
                      View bill
                    </a>
                  )}
                </span>
                <span className="tabular-nums">{inr(b.amount)}</span>
                {b.status === "submitted" ? (
                  <span className="flex gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => bill(b.id, "verified")}
                      className="text-[var(--dz-ok)] hover:underline"
                    >
                      Verify
                    </button>
                    <button
                      type="button"
                      onClick={() => bill(b.id, "rejected")}
                      className="text-[var(--dz-err)] hover:underline"
                    >
                      Reject
                    </button>
                  </span>
                ) : (
                  <Pill tone={b.status === "verified" ? "ok" : "err"}>
                    {b.status}
                  </Pill>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {r.history.length > 1 && (
        <details className="mt-3 text-xs text-[var(--dz-muted)]">
          <summary className="cursor-pointer">History</summary>
          <ol className="mt-1 space-y-0.5">
            {r.history.map((h, i) => (
              <li key={i}>
                {when(h.at)} · {h.action}
                {h.amount ? ` · ${inr(h.amount)}` : ""} · {h.by_name ?? ""}
                {h.remarks ? ` · ${h.remarks}` : ""}
              </li>
            ))}
          </ol>
        </details>
      )}

      {r.status === "pending" &&
        (mode === null ? (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={() => setMode("approve")}>
              Approve in full
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setMode("partial")}
            >
              Approve part
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setMode("reject")}
              className="text-[var(--dz-err)]"
            >
              Reject
            </Button>
            {left && left.allocated > 0 && (
              <span className="text-xs text-[var(--dz-muted)]">
                {inr(left.remaining)} left in this club&apos;s allocation
              </span>
            )}
          </div>
        ) : (
          <div className="mt-4 grid gap-3 border-t border-[var(--dz-border)] pt-4 sm:grid-cols-[10rem_minmax(0,1fr)]">
            {mode === "partial" && (
              <Field label="Approved amount (INR)">
                <input
                  type="number"
                  min={1}
                  max={r.amount_requested - 1}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className={inputCls}
                />
              </Field>
            )}
            <Field
              label={
                mode === "reject" ? "Reason (required)" : "Remarks (optional)"
              }
              className={mode === "partial" ? "" : "sm:col-span-2"}
            >
              <input
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                maxLength={1000}
                className={inputCls}
              />
            </Field>
            {err && (
              <div className="sm:col-span-2">
                <Alert>{err}</Alert>
              </div>
            )}
            <div className="flex gap-2 sm:col-span-2">
              <Button
                size="sm"
                onClick={decide}
                disabled={
                  busy ||
                  (mode === "reject" && !remarks.trim()) ||
                  (mode === "partial" && !(Number(amount) > 0))
                }
              >
                {busy
                  ? "Saving…"
                  : mode === "approve"
                    ? `Approve ${inr(r.amount_requested)}`
                    : mode === "partial"
                      ? "Approve part"
                      : "Reject"}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setMode(null)}
                disabled={busy}
              >
                Cancel
              </Button>
            </div>
          </div>
        ))}
      {err && mode === null && (
        <div className="mt-2">
          <Alert>{err}</Alert>
        </div>
      )}
    </li>
  );
}
