"use client";

import type React from "react";
import { useCallback, useEffect, useState } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { clubApi, shortDate } from "@/components/club/clubApi";
import {
  inr,
  semesterLabel,
  semesters,
  semesterOf,
} from "@/lib/admin/governance";
import {
  BUDGET_STATUS_LABEL,
  EXPENSE_CATEGORIES,
  EXPENSE_LABEL,
} from "@/lib/admin/budget";
import { useSessionState } from "@/lib/session-state";

type Req = {
  id: string;
  event_id: string | null;
  category: (typeof EXPENSE_CATEGORIES)[number];
  description: string;
  estimate: { item: string; amount: number }[];
  documents: { url: string; name: string }[];
  amount_requested: number;
  amount_approved: number | null;
  status: string;
  remarks: string | null;
  created_at: string;
  events: { name: string } | null;
};
type Expense = {
  id: string;
  request_id: string;
  description: string;
  amount: number;
  bill_url: string | null;
  status: string;
  remarks: string | null;
};
type Data = {
  available: boolean;
  allocation: { allocated: number; note: string | null } | null;
  requests: Req[];
  expenses: Expense[];
};
type EventOpt = { id: string; name: string };

const PILL: Record<string, string> = {
  pending: "og-pill og-pill--wait",
  approved: "og-pill og-pill--ok",
  partial: "og-pill og-pill--warn",
  rejected: "og-pill og-pill--bad",
  withdrawn: "og-pill",
};

/** The club's budget for a semester: allocation, requests and bills. */
export default function ClubBudgetPage() {
  const [semester, setSemester] = useSessionState("club:budget:semester", () =>
    semesterOf(new Date())
  );
  const [data, setData] = useSessionState<Data | null>(
    `club:budget:${semester}`,
    null
  );
  const [events, setEvents] = useSessionState<EventOpt[]>(
    "club:event-options",
    []
  );
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await clubApi<Data>(`/api/club/budget?semester=${semester}`));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load");
    }
  }, [semester, setData]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);
  useEffect(() => {
    // The activity route already lists the club's own events.
    clubApi<{ events: EventOpt[] }>("/api/club/activity")
      .then((d) => setEvents(d.events ?? []))
      .catch(() => {});
  }, [setEvents]);

  const approved = (data?.requests ?? [])
    .filter((r) => r.status === "approved" || r.status === "partial")
    .reduce((s, r) => s + Number(r.amount_approved ?? 0), 0);
  const pending = (data?.requests ?? [])
    .filter((r) => r.status === "pending")
    .reduce((s, r) => s + Number(r.amount_requested), 0);

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.02em]">Budget</h1>
          <p className="mt-1 text-sm text-[var(--og-muted)]">
            Ask the college for money for your events and add the bills
            afterwards.
          </p>
        </div>
        <select
          aria-label="Semester"
          value={semester}
          onChange={(e) => setSemester(e.target.value)}
          className="og-input h-10 w-auto"
        >
          {semesters().map((s) => (
            <option key={s.key} value={s.key}>
              {semesterLabel(s.key)}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <p role="alert" className="og-note text-[var(--og-bad,#f87171)]">
          {error}
        </p>
      )}
      {!data ? (
        <p className="flex items-center gap-2 text-sm text-[var(--og-muted)]">
          <Loader2 className="size-4 animate-spin" aria-hidden /> Loading…
        </p>
      ) : !data.available ? (
        <p className="og-note">
          Budgets are not set up yet. Ask the college admin.
        </p>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-[var(--og-line)] bg-[var(--og-line)] sm:grid-cols-4">
            {[
              [
                "Allocated",
                data.allocation ? inr(data.allocation.allocated) : "Not set",
              ],
              ["Approved", inr(approved)],
              [
                "Left",
                data.allocation
                  ? inr(data.allocation.allocated - approved)
                  : "—",
              ],
              ["Waiting", inr(pending)],
            ].map(([k, v]) => (
              <div key={k} className="bg-[var(--og-paper)] px-4 py-3">
                <dt className="text-xs text-[var(--og-paper-muted)]">{k}</dt>
                <dd className="mt-1 text-xl font-semibold tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>

          {form ? (
            <RequestForm
              semester={semester}
              events={events}
              onCancel={() => setForm(false)}
              onDone={() => {
                setForm(false);
                void load();
              }}
            />
          ) : (
            <button
              type="button"
              className="og-btn w-fit"
              onClick={() => setForm(true)}
            >
              <Plus className="size-4" aria-hidden /> New request
            </button>
          )}

          <section className="flex flex-col gap-3">
            <h2 className="og-h2">Requests · {semesterLabel(semester)}</h2>
            {data.requests.length === 0 ? (
              <p className="text-sm text-[var(--og-muted)]">
                No requests this semester.
              </p>
            ) : (
              data.requests.map((r) => (
                <RequestCard
                  key={r.id}
                  r={r}
                  bills={data.expenses.filter((x) => x.request_id === r.id)}
                  onDone={load}
                />
              ))
            )}
          </section>
        </>
      )}
    </div>
  );
}

function RequestForm({
  semester,
  events,
  onCancel,
  onDone,
}: {
  semester: string;
  events: EventOpt[];
  onCancel: () => void;
  onDone: () => void;
}) {
  const [f, setF] = useState({
    category: "venue" as Req["category"],
    event_id: "",
    description: "",
  });
  const [lines, setLines] = useState([{ item: "", amount: "" }]);
  const [docs, setDocs] = useState([{ url: "", name: "" }]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const total = lines.reduce((s, l) => s + (Number(l.amount) || 0), 0);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await clubApi("/api/club/budget", {
        method: "POST",
        body: JSON.stringify({
          kind: "request",
          semester,
          category: f.category,
          event_id: f.event_id || null,
          description: f.description.trim(),
          estimate: lines
            .filter((l) => l.item.trim() && Number(l.amount) > 0)
            .map((l) => ({ item: l.item.trim(), amount: Number(l.amount) })),
          documents: docs
            .filter((d) => d.url.trim())
            .map((d) => ({ url: d.url.trim(), name: d.name.trim() })),
          amount_requested: total,
        }),
      });
      onDone();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not send");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={submit}
      className="og-paper grid gap-4 rounded-xl p-5 sm:grid-cols-2"
    >
      <label>
        <span className="og-label">Expense type</span>
        <select
          value={f.category}
          onChange={(e) =>
            setF({ ...f, category: e.target.value as Req["category"] })
          }
          className="og-input"
        >
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {EXPENSE_LABEL[c]}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span className="og-label">Event (optional)</span>
        <select
          value={f.event_id}
          onChange={(e) => setF({ ...f, event_id: e.target.value })}
          className="og-input"
        >
          <option value="">Not for one event</option>
          {events.map((ev) => (
            <option key={ev.id} value={ev.id}>
              {ev.name}
            </option>
          ))}
        </select>
      </label>
      <label className="sm:col-span-2">
        <span className="og-label">What is it for?</span>
        <textarea
          required
          minLength={3}
          maxLength={2000}
          rows={3}
          value={f.description}
          onChange={(e) => setF({ ...f, description: e.target.value })}
          className="og-input h-auto py-2"
        />
      </label>
      <fieldset className="sm:col-span-2">
        <legend className="og-label">Estimate (INR)</legend>
        <div className="flex flex-col gap-2">
          {lines.map((l, i) => (
            <div key={i} className="flex gap-2">
              <input
                aria-label="Item"
                placeholder="Item"
                value={l.item}
                onChange={(e) =>
                  setLines(
                    lines.map((x, j) =>
                      j === i ? { ...x, item: e.target.value } : x
                    )
                  )
                }
                className="og-input flex-1"
              />
              <input
                aria-label="Amount"
                type="number"
                min={1}
                placeholder="₹"
                value={l.amount}
                onChange={(e) =>
                  setLines(
                    lines.map((x, j) =>
                      j === i ? { ...x, amount: e.target.value } : x
                    )
                  )
                }
                className="og-input w-32"
              />
              <button
                type="button"
                aria-label="Remove line"
                onClick={() =>
                  setLines(
                    lines.length > 1 ? lines.filter((_, j) => j !== i) : lines
                  )
                }
                className="og-ghost px-2"
              >
                <Trash2 className="size-4" />
              </button>
            </div>
          ))}
          <button
            type="button"
            className="og-ghost w-fit text-xs"
            onClick={() => setLines([...lines, { item: "", amount: "" }])}
          >
            <Plus className="size-3.5" aria-hidden /> Add line
          </button>
        </div>
      </fieldset>
      <fieldset className="sm:col-span-2">
        <legend className="og-label">
          Quotes / supporting papers (https links)
        </legend>
        <div className="flex flex-col gap-2">
          {docs.map((d, i) => (
            <div key={i} className="flex gap-2">
              <input
                aria-label="Document link"
                placeholder="https://…"
                value={d.url}
                onChange={(e) =>
                  setDocs(
                    docs.map((x, j) =>
                      j === i ? { ...x, url: e.target.value } : x
                    )
                  )
                }
                className="og-input flex-1"
              />
              <input
                aria-label="Document name"
                placeholder="Name"
                value={d.name}
                onChange={(e) =>
                  setDocs(
                    docs.map((x, j) =>
                      j === i ? { ...x, name: e.target.value } : x
                    )
                  )
                }
                className="og-input w-40"
              />
            </div>
          ))}
          {docs.length < 10 && (
            <button
              type="button"
              className="og-ghost w-fit text-xs"
              onClick={() => setDocs([...docs, { url: "", name: "" }])}
            >
              <Plus className="size-3.5" aria-hidden /> Add document
            </button>
          )}
        </div>
      </fieldset>
      <p className="text-sm sm:col-span-2">
        Total requested: <strong className="tabular-nums">{inr(total)}</strong>
      </p>
      {err && (
        <p role="alert" className="text-sm text-red-400 sm:col-span-2">
          {err}
        </p>
      )}
      <div className="flex gap-2 sm:col-span-2">
        <button type="submit" className="og-btn" disabled={busy || total <= 0}>
          {busy ? "Sending…" : "Send request"}
        </button>
        <button
          type="button"
          className="og-ghost"
          onClick={onCancel}
          disabled={busy}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

function RequestCard({
  r,
  bills,
  onDone,
}: {
  r: Req;
  bills: Expense[];
  onDone: () => void;
}) {
  const [bill, setBill] = useState({
    description: "",
    amount: "",
    bill_url: "",
  });
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const run = async (fn: () => Promise<unknown>) => {
    setErr(null);
    try {
      await fn();
      onDone();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Something went wrong");
    }
  };
  return (
    <article className="og-paper rounded-xl p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-medium">
            {EXPENSE_LABEL[r.category]}
            {r.events?.name ? (
              <span className="text-[var(--og-paper-muted)]">
                {" "}
                · {r.events.name}
              </span>
            ) : null}
          </p>
          <p className="text-xs text-[var(--og-paper-muted)]">
            Sent {shortDate(r.created_at)}
          </p>
        </div>
        <div className="text-right">
          <p className="font-semibold tabular-nums">
            {inr(r.amount_requested)}
          </p>
          {r.amount_approved !== null && (
            <p className="text-xs text-emerald-400">
              Approved {inr(r.amount_approved)}
            </p>
          )}
          <span className={PILL[r.status]}>
            {BUDGET_STATUS_LABEL[r.status]}
          </span>
        </div>
      </div>
      <p className="mt-2 whitespace-pre-line text-sm">{r.description}</p>
      {r.remarks && (
        <p className="mt-2 text-sm text-[var(--og-paper-muted)]">
          College remarks: {r.remarks}
        </p>
      )}
      {bills.length > 0 && (
        <ul className="mt-3 space-y-1 border-t border-[var(--og-line)] pt-3 text-sm">
          {bills.map((b) => (
            <li key={b.id} className="flex justify-between gap-3">
              <span>
                {b.description}
                {b.bill_url && (
                  <a
                    href={b.bill_url}
                    target="_blank"
                    rel="noreferrer"
                    className="ml-2 text-xs underline"
                  >
                    bill
                  </a>
                )}
              </span>
              <span className="tabular-nums">
                {inr(b.amount)} ·{" "}
                <span
                  className={
                    b.status === "verified"
                      ? "text-emerald-400"
                      : b.status === "rejected"
                        ? "text-red-400"
                        : "text-[var(--og-paper-muted)]"
                  }
                >
                  {b.status}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {err && (
        <p role="alert" className="mt-2 text-sm text-red-400">
          {err}
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {r.status === "pending" && (
          <button
            type="button"
            className="og-ghost text-xs"
            onClick={() =>
              confirm("Withdraw this request?") &&
              run(() =>
                clubApi(`/api/club/budget?id=${r.id}`, {
                  method: "PATCH",
                  body: JSON.stringify({ action: "withdraw" }),
                })
              )
            }
          >
            Withdraw
          </button>
        )}
        {(r.status === "approved" || r.status === "partial") && !open && (
          <button
            type="button"
            className="og-ghost text-xs"
            onClick={() => setOpen(true)}
          >
            <Plus className="size-3.5" aria-hidden /> Add a bill
          </button>
        )}
      </div>
      {open && (
        <form
          className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_8rem_minmax(0,1fr)_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            void run(() =>
              clubApi("/api/club/budget", {
                method: "POST",
                body: JSON.stringify({
                  kind: "expense",
                  request_id: r.id,
                  description: bill.description.trim(),
                  amount: Number(bill.amount),
                  ...(bill.bill_url.trim()
                    ? { bill_url: bill.bill_url.trim() }
                    : {}),
                }),
              })
            ).then(() => {
              setOpen(false);
              setBill({ description: "", amount: "", bill_url: "" });
            });
          }}
        >
          <input
            required
            aria-label="What was bought"
            placeholder="What was bought"
            value={bill.description}
            onChange={(e) => setBill({ ...bill, description: e.target.value })}
            className="og-input"
          />
          <input
            required
            aria-label="Amount"
            type="number"
            min={1}
            placeholder="₹"
            value={bill.amount}
            onChange={(e) => setBill({ ...bill, amount: e.target.value })}
            className="og-input"
          />
          <input
            aria-label="Bill link"
            placeholder="Bill link (https)"
            value={bill.bill_url}
            onChange={(e) => setBill({ ...bill, bill_url: e.target.value })}
            className="og-input"
          />
          <button type="submit" className="og-btn">
            Add
          </button>
        </form>
      )}
    </article>
  );
}
