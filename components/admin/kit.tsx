"use client";

/**
 * Small building blocks the admin console screens share, on the dz
 * tokens the rest of the console already uses: data loading, a number
 * strip, status pills, tables, fields and a semester picker.
 */

import type React from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { semesters, semesterOf } from "@/lib/admin/governance";
import { readSessionState, useSessionState } from "@/lib/session-state";
import { stackLabels } from "@/lib/stack-labels";

// ── Data ───────────────────────────────────────────────────────────────────

/**
 * GET a JSON API ({ data }) and keep it fresh with reload(). What loaded once
 * is shown at once on the next visit while it refreshes in the background.
 */
export function useApi<T>(url: string | null, opts: { every?: number } = {}) {
  const key = url ? `api:${url}` : null;
  const [kept, setData] = useSessionState<T | null>(key, null);
  // While another url loads for the first time, the previous answer stays.
  const [last, setLast] = useState<T | null>(null);
  const data = kept ?? last;
  const [error, setError] = useState<string | null>(null);
  const [busy, setLoading] = useState(!!url);
  const loading = busy && kept === null;
  const seq = useRef(0);

  const load = useCallback(async () => {
    if (!url) return;
    const n = ++seq.current;
    setLoading(true);
    try {
      const res = await fetch(url, { cache: "no-store" });
      const body = await res.json().catch(() => ({}));
      if (n !== seq.current) return;
      if (!res.ok) {
        setError(body?.error ?? "Could not load. Try again.");
      } else {
        setError(null);
        setData(body.data as T);
        setLast(body.data as T);
      }
    } catch {
      if (n === seq.current && !readSessionState(`api:${url}`))
        setError("Network error. Try again.");
    } finally {
      if (n === seq.current) setLoading(false);
    }
  }, [url, setData]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    if (!opts.every) return;
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, opts.every);
    return () => clearInterval(t);
  }, [load, opts.every]);

  return { data, error, loading, reload: load, setData };
}

/** Send JSON; resolves to { ok, data?, error? }. */
export async function send<T = unknown>(
  url: string,
  method: "POST" | "PUT" | "PATCH" | "DELETE",
  body?: unknown
): Promise<{ ok: boolean; data?: T; error?: string }> {
  try {
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) {
      const issue = Array.isArray(j?.details) ? j.details[0]?.message : null;
      return { ok: false, error: issue || j?.error || "Something went wrong." };
    }
    return { ok: true, data: j.data as T };
  } catch {
    return { ok: false, error: "Network error. Try again." };
  }
}

// ── Formatting ─────────────────────────────────────────────────────────────

export const when = (iso?: string | null) =>
  iso
    ? new Date(iso).toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "—";

export const day = (iso?: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";

export const num = (n: number | null | undefined) =>
  (n ?? 0).toLocaleString("en-IN");

// ── Layout pieces ──────────────────────────────────────────────────────────

/** A row of numbers in one bordered strip (no card per number). */
export function Stats({
  items,
}: {
  items: {
    label: string;
    value: React.ReactNode;
    sub?: React.ReactNode;
    tone?: Tone;
  }[];
}) {
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-[var(--dz-border)] bg-[var(--dz-border)] max-sm:[&>:last-child:nth-child(odd)]:col-span-2 sm:grid-cols-3 lg:grid-cols-6">
      {items.map((s) => (
        <div key={s.label} className="bg-[var(--dz-surface-1)] px-4 py-3">
          <dt className="text-xs text-[var(--dz-muted)]">{s.label}</dt>
          <dd
            className={`mt-1 text-xl font-semibold tabular-nums ${s.tone ? TONE_TEXT[s.tone] : "text-[var(--dz-text)]"}`}
          >
            {s.value}
          </dd>
          {s.sub !== undefined && (
            <dd className="mt-0.5 text-xs text-[var(--dz-muted)]">{s.sub}</dd>
          )}
        </div>
      ))}
    </dl>
  );
}

export type Tone = "ok" | "warn" | "err" | "muted" | "info" | "accent";

const TONE_TEXT: Record<Tone, string> = {
  ok: "text-[var(--dz-ok)]",
  warn: "text-[var(--dz-warn)]",
  err: "text-[var(--dz-err)]",
  muted: "text-[var(--dz-muted)]",
  info: "text-[var(--dz-info)]",
  accent: "text-[var(--dz-accent)]",
};

export function Pill({
  tone = "muted",
  children,
}: {
  tone?: Tone;
  children: React.ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-current/25 px-2 py-0.5 text-[11px] font-medium ${TONE_TEXT[tone]}`}
    >
      {children}
    </span>
  );
}

export function Section({
  title,
  action,
  children,
  id,
}: {
  title: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  id?: string;
}) {
  return (
    <section id={id} className="scroll-mt-20">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-[var(--dz-text)]">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** A plain, scrollable data table. */
export function Table({
  head,
  children,
  empty,
  isEmpty,
}: {
  head: React.ReactNode[];
  children: React.ReactNode;
  empty?: string;
  isEmpty?: boolean;
}) {
  if (isEmpty)
    return (
      <p className="text-sm text-[var(--dz-muted)]">
        {empty ?? "Nothing here yet."}
      </p>
    );
  return (
    <div className="relative overflow-x-auto rounded-xl border border-[var(--dz-border)]">
      <table
        className={`tbl-stack w-full text-sm ${head[0] ? "" : "tbl-check"} ${head.at(-1) ? "" : "tbl-act"}`}
        style={stackLabels(head)}
      >
        <thead>
          <tr className="border-b border-[var(--dz-border)] text-left text-xs text-[var(--dz-muted)]">
            {head.map((h, i) => (
              <th key={i} className="whitespace-nowrap p-3 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="[&>tr]:border-b [&>tr]:border-[var(--dz-border)] [&>tr:last-child]:border-0 [&_td]:p-3 [&_td]:align-baseline">
          {children}
        </tbody>
      </table>
    </div>
  );
}

export const inputCls =
  "h-9 w-full rounded-md border border-[var(--dz-border)] bg-[var(--dz-surface-1)] px-2.5 text-sm text-[var(--dz-text)] disabled:opacity-50";

export const selectCls = `${inputCls} [&>option]:bg-[var(--dz-surface-2)]`;

/** Same controls sized to their content (for toolbars and pickers). */
export const inputFit = inputCls.replace("w-full", "w-auto max-w-full");
export const selectFit = selectCls.replace("w-full", "w-auto max-w-full");

export function Field({
  label,
  hint,
  children,
  className = "",
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={`grid gap-1 text-sm ${className}`}>
      <span className="text-xs text-[var(--dz-muted)]">{label}</span>
      {children}
      {hint && <span className="text-xs text-[var(--dz-faint)]">{hint}</span>}
    </label>
  );
}

export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <p
      className="flex items-center gap-2 text-sm text-[var(--dz-muted)]"
      role="status"
    >
      <Loader2 className="size-4 animate-spin" aria-hidden />
      {label}
    </p>
  );
}

export function Alert({
  children,
  tone = "err",
}: {
  children: React.ReactNode;
  tone?: Tone;
}) {
  return (
    <p
      role={tone === "err" ? "alert" : "status"}
      className={`rounded-lg border border-current/25 px-3 py-2 text-sm ${TONE_TEXT[tone]}`}
    >
      {children}
    </p>
  );
}

/** The feature's table is missing: the migration hasn't been run. */
export function NeedsMigration({ file }: { file: string }) {
  return (
    <Alert tone="warn">
      This section needs a database update. Run{" "}
      <code className="font-mono">{file}</code> in the Supabase SQL editor, then
      reload.
    </Alert>
  );
}

export function SemesterPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  const list = semesters();
  const options = list.some((s) => s.key === value)
    ? list
    : [{ key: value, label: value, from: "", to: "" }, ...list];
  return (
    <select
      aria-label="Semester"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={selectFit}
    >
      {options.map((s) => (
        <option key={s.key} value={s.key}>
          {s.label.replace("semester ", "")}
        </option>
      ))}
    </select>
  );
}

export const currentSemester = () => semesterOf(new Date());

/**
 * ref for a side panel made with <dialog>: the browser moves the focus in,
 * keeps it there, and gives it back when the panel goes.
 */
export const asModal = (d: HTMLDialogElement | null) => {
  if (!d) return;
  d.showModal();
  return () => d.close();
};
