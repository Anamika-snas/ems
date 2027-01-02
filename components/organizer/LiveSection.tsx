"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  CheckCircle2,
  Download,
  Loader2,
  Pause,
  Play,
  QrCode,
  Search,
  Undo2,
  UserCheck,
  XCircle,
  AlertTriangle,
} from "lucide-react";
import { clubApi } from "@/components/club/clubApi";
import { QrScanner } from "@/components/organizer/QrScanner";
import type { LiveStats, Participant } from "@/lib/events/live-stats";
import { stackLabels } from "@/lib/stack-labels";

type Live = {
  generated_at: string;
  event: {
    id: string;
    name: string;
    start_datetime: string | null;
    end_datetime: string | null;
    registration_closes_at: string | null;
    stage: string;
    stage_label: string;
  };
  stats: LiveStats;
  growth: { date: string; count: number; total: number }[];
  departments: { label: string; registered: number; attended: number }[];
  years: { label: string; registered: number; attended: number }[];
  participants: Participant[];
  recent: {
    id: string;
    name: string;
    roll_no: string | null;
    at: string;
    method: string;
    walk_in: boolean;
  }[];
  log:
    | {
        id: string;
        action: string;
        method: string | null;
        name: string | null;
        detail: string | null;
        created_at: string;
      }[]
    | null;
};

type ScanResult = { tone: "ok" | "warn" | "err"; text: string; at: number };

const POLL_MS = 5000;
const PAGE = 25;
const C_REG = "#6d5ee8";
const C_ATT = "#34d399";
const AXIS = { fill: "#a1a1ad", fontSize: 11 };

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
  });
const dateTime = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });

const STATUS_LABEL: Record<Participant["status"], string> = {
  confirmed: "Confirmed",
  pending: "Pending",
  waitlist: "Waitlist",
  rejected: "Rejected",
};
const STATUS_PILL: Record<Participant["status"], string> = {
  confirmed: "og-pill--ok",
  pending: "og-pill--warn",
  waitlist: "og-pill--wait",
  rejected: "og-pill--bad",
};
const LOG_LABEL: Record<string, string> = {
  check_in: "Checked in (QR)",
  manual_add: "Checked in by hand",
  duplicate_scan: "Scanned again",
  rejected_scan: "Scan refused",
  remove: "Check-in removed",
  import: "Attendance list imported",
};

function csvCell(v: unknown) {
  const s = v == null ? "" : String(v);
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

/**
 * Live event dashboard: counts, charts, QR check-in and the participant
 * list, refreshed every few seconds from the event's records.
 */
export function LiveSection({
  eventId,
  eventName,
}: {
  eventId: string;
  eventName: string;
}) {
  const [data, setData] = useState<Live | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [scanning, setScanning] = useState(false);
  const [code, setCode] = useState("");
  const [result, setResult] = useState<ScanResult | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const inFlight = useRef(false);

  const load = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      setData(await clubApi<Live>(`/api/events/${eventId}/live`));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't refresh");
    } finally {
      inFlight.current = false;
    }
  }, [eventId]);

  // Poll while the tab is visible and not paused (tables are server-only,
  // so database realtime can't reach the browser).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    if (paused) return;
    const t = setInterval(() => {
      setNow(Date.now());
      if (document.visibilityState === "visible") void load();
    }, POLL_MS);
    const onVis = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [load, paused]);

  const checkIn = useCallback(
    async (body: { token: string } | { registration_id: string }) => {
      setBusy("checkin");
      try {
        const d = await clubApi<{
          attendee: { name: string; roll_no: string | null };
        }>(`/api/events/${eventId}/checkin`, {
          method: "POST",
          body: JSON.stringify(body),
        });
        setResult({
          tone: "ok",
          text: `${d.attendee.name}${d.attendee.roll_no ? ` (${d.attendee.roll_no})` : ""} checked in`,
          at: Date.now(),
        });
        navigator.vibrate?.(60);
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Check-in failed";
        setResult({
          tone: /already checked in/i.test(msg) ? "warn" : "err",
          text: msg,
          at: Date.now(),
        });
        navigator.vibrate?.([40, 60, 40]);
      } finally {
        setBusy(null);
        void load();
      }
    },
    [eventId, load]
  );

  const undo = async (p: Participant) => {
    if (!p.attendance_id || !confirm(`Remove ${p.name}'s check-in?`)) return;
    setBusy(`undo:${p.id}`);
    try {
      await clubApi(
        `/api/events/${eventId}/attendance?attendeeId=${p.attendance_id}`,
        { method: "DELETE" }
      );
      setResult({
        tone: "warn",
        text: `${p.name}'s check-in removed`,
        at: Date.now(),
      });
    } catch (e) {
      setResult({
        tone: "err",
        text: e instanceof Error ? e.message : "Couldn't remove",
        at: Date.now(),
      });
    } finally {
      setBusy(null);
      void load();
    }
  };

  if (!data)
    return error ? (
      <p className="text-sm text-red-300">{error}</p>
    ) : (
      <div className="space-y-4">
        <div className="og-skel h-24" />
        <div className="og-skel h-72" />
      </div>
    );

  const s = data.stats;
  const age = Math.max(
    0,
    Math.round((now - Date.parse(data.generated_at)) / 1000)
  );
  const closes = data.event.registration_closes_at;
  const statusMix = [
    {
      label: "Status",
      confirmed: s.confirmed,
      pending: s.pending,
      waitlist: s.waitlist,
      rejected: s.rejected,
    },
  ];

  return (
    <div className="flex flex-col gap-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span
            className="flex items-center gap-2 text-[var(--og-muted)]"
            aria-live="off"
          >
            <span
              aria-hidden
              className={`size-2 rounded-full ${paused ? "bg-zinc-500" : error ? "bg-amber-400" : "animate-pulse bg-emerald-400"}`}
            />
            {paused
              ? "Paused"
              : error
                ? "Reconnecting…"
                : `Live · updated ${age < 3 ? "just now" : `${age}s ago`}`}
          </span>
        </div>
        <button
          type="button"
          className="og-ghost h-9 px-3 text-sm"
          onClick={() => setPaused(!paused)}
        >
          {paused ? (
            <Play className="size-4" aria-hidden />
          ) : (
            <Pause className="size-4" aria-hidden />
          )}
          {paused ? "Resume" : "Pause updates"}
        </button>
      </div>

      {/* Key numbers: one strip, not a wall of cards */}
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-[var(--og-paper-line)] bg-[var(--og-paper-line)] sm:grid-cols-3 lg:grid-cols-6">
        {(
          [
            ["Registrations", s.total, null],
            ["Confirmed", s.confirmed, null],
            [
              "Checked in",
              s.checkedIn,
              s.walkIns
                ? `${s.walkIns} walk-in${s.walkIns === 1 ? "" : "s"}`
                : null,
            ],
            [
              "Pending",
              s.pending,
              s.waitlist ? `${s.waitlist} on waitlist` : null,
            ],
            [
              "Seats left",
              s.seatsLeft ?? "No limit",
              s.capacity ? `of ${s.capacity}` : null,
            ],
            [
              "Attendance",
              s.attendanceRate == null ? "—" : `${s.attendanceRate}%`,
              `${s.confirmedCheckedIn} of ${s.confirmed} confirmed`,
            ],
          ] as const
        ).map(([label, value, sub]) => (
          <div key={label} className="bg-[var(--og-paper)] p-4">
            <dt className="text-xs text-[var(--og-paper-muted)]">{label}</dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums">
              {value}
            </dd>
            {sub && (
              <dd className="mt-0.5 text-xs text-[var(--og-paper-muted)]">
                {sub}
              </dd>
            )}
          </div>
        ))}
      </dl>

      {/* Progress */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Meter
          label="Seats filled"
          value={s.fillRate}
          detail={
            s.capacity
              ? `${s.capacity - (s.seatsLeft ?? 0)} of ${s.capacity} seats taken`
              : "No seat limit set"
          }
        />
        <Meter
          label="Checked in"
          value={s.attendanceRate}
          tone="att"
          detail={
            closes
              ? Date.parse(closes) > now
                ? `Registration closes ${dateTime(closes)}`
                : `Registration closed ${dateTime(closes)}`
              : "No registration deadline set"
          }
        />
      </div>

      {/* Check-in */}
      <section
        aria-labelledby="checkin-h"
        className="og-paper rounded-xl p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="checkin-h" className="text-sm font-semibold">
            Check-in
          </h2>
          <button
            type="button"
            className={
              scanning ? "og-ghost h-9 px-3 text-sm" : "og-btn h-9 px-3 text-sm"
            }
            onClick={() => setScanning(!scanning)}
          >
            <QrCode className="size-4" aria-hidden />
            {scanning ? "Close camera" : "Scan passes"}
          </button>
        </div>
        <div
          className={`mt-4 grid gap-5 ${scanning ? "md:grid-cols-[minmax(0,320px)_minmax(0,1fr)]" : ""}`}
        >
          {scanning && (
            <QrScanner
              paused={busy === "checkin"}
              onCode={(t) => void checkIn({ token: t })}
            />
          )}
          <div className="flex min-w-0 flex-col gap-4">
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (code.trim()) void checkIn({ token: code.trim() });
                setCode("");
              }}
            >
              <label className="sr-only" htmlFor="pass-code">
                Pass code
              </label>
              <input
                id="pass-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Or paste a pass code (EMS1.…)"
                className="og-input h-10 min-w-0 flex-1 font-mono text-xs"
                autoComplete="off"
              />
              <button
                type="submit"
                className="og-ghost h-10 px-3 text-sm"
                disabled={!code.trim() || busy !== null}
              >
                Check in
              </button>
            </form>

            <div aria-live="assertive" className="-mt-2 empty:mt-0">
              {busy === "checkin" ? (
                <p className="flex items-center gap-2 rounded-lg bg-white/[0.03] px-3 py-3 text-sm">
                  <Loader2 className="size-4 animate-spin" aria-hidden />{" "}
                  Checking…
                </p>
              ) : (
                result && (
                  <p
                    key={result.at}
                    className={`og-rise flex items-center gap-2 rounded-lg px-3 py-3 text-sm font-medium ${
                      result.tone === "ok"
                        ? "bg-emerald-500/10 text-emerald-300"
                        : result.tone === "warn"
                          ? "bg-amber-500/10 text-amber-300"
                          : "bg-red-500/10 text-red-300"
                    }`}
                  >
                    {result.tone === "ok" ? (
                      <CheckCircle2 className="size-4 shrink-0" aria-hidden />
                    ) : result.tone === "warn" ? (
                      <AlertTriangle className="size-4 shrink-0" aria-hidden />
                    ) : (
                      <XCircle className="size-4 shrink-0" aria-hidden />
                    )}
                    {result.text}
                  </p>
                )
              )}
            </div>

            <div>
              <h3 className="text-xs font-medium text-[var(--og-paper-muted)]">
                Latest check-ins
              </h3>
              {data.recent.length === 0 ? (
                <p className="mt-2 text-sm text-[var(--og-paper-muted)]">
                  Nobody yet.
                </p>
              ) : (
                <ul className="mt-2 divide-y divide-[var(--og-paper-line)] text-sm">
                  {data.recent.map((r) => (
                    <li key={r.id} className="flex items-center gap-3 py-2">
                      <UserCheck
                        className="size-4 shrink-0 text-emerald-400"
                        aria-hidden
                      />
                      <span className="min-w-0 flex-1 truncate">
                        {r.name}
                        {r.roll_no && (
                          <span className="ml-2 font-mono text-xs text-[var(--og-paper-muted)]">
                            {r.roll_no}
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 text-xs text-[var(--og-paper-muted)]">
                        {r.walk_in
                          ? "Walk-in · "
                          : r.method === "qr"
                            ? "QR · "
                            : ""}
                        {time(r.at)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Chart title="Registrations over time" empty={data.growth.length === 0}>
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart
              data={data.growth}
              margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
            >
              <defs>
                <linearGradient id="lv-grow" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={C_REG} stopOpacity={0.35} />
                  <stop offset="100%" stopColor={C_REG} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="rgba(255,255,255,.06)" vertical={false} />
              <XAxis
                dataKey="date"
                tick={AXIS}
                tickLine={false}
                axisLine={false}
                tickFormatter={(d) =>
                  new Date(`${d}T12:00:00+05:30`).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "short",
                  })
                }
                minTickGap={24}
              />
              <YAxis
                tick={AXIS}
                tickLine={false}
                axisLine={false}
                allowDecimals={false}
              />
              <Tooltip
                contentStyle={{
                  background: "#17171e",
                  border: "1px solid rgba(255,255,255,.12)",
                  borderRadius: 8,
                  fontSize: 12,
                }}
                labelFormatter={(d) =>
                  new Date(`${d}T12:00:00+05:30`).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "long",
                  })
                }
                formatter={(v, name) => [
                  v,
                  name === "total" ? "Total so far" : "That day",
                ]}
              />
              <Area
                type="monotone"
                dataKey="total"
                stroke={C_REG}
                strokeWidth={2}
                fill="url(#lv-grow)"
              />
              <Area
                type="monotone"
                dataKey="count"
                stroke="#a1a1ad"
                strokeWidth={1}
                strokeDasharray="3 3"
                fill="none"
              />
            </AreaChart>
          </ResponsiveContainer>
        </Chart>

        <Chart title="Registration status" empty={s.total === 0}>
          <ResponsiveContainer width="100%" height={96}>
            <BarChart
              data={statusMix}
              layout="vertical"
              margin={{ top: 0, right: 8, left: 0, bottom: 0 }}
              barSize={26}
            >
              <XAxis type="number" hide domain={[0, Math.max(s.total, 1)]} />
              <YAxis type="category" dataKey="label" hide />
              <Tooltip
                cursor={false}
                contentStyle={{
                  background: "#17171e",
                  border: "1px solid rgba(255,255,255,.12)",
                  borderRadius: 8,
                  fontSize: 12,
                }}
              />
              <Bar
                dataKey="confirmed"
                stackId="s"
                fill="#34d399"
                name="Confirmed"
                radius={[4, 0, 0, 4]}
              />
              <Bar
                dataKey="pending"
                stackId="s"
                fill="#fbbf24"
                name="Pending"
              />
              <Bar
                dataKey="waitlist"
                stackId="s"
                fill="#8b7cf6"
                name="Waitlist"
              />
              <Bar
                dataKey="rejected"
                stackId="s"
                fill="#f87171"
                name="Rejected"
                radius={[0, 4, 4, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
          <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-[var(--og-paper-muted)]">
            {(
              [
                ["#34d399", "Confirmed", s.confirmed],
                ["#fbbf24", "Pending", s.pending],
                ["#8b7cf6", "Waitlist", s.waitlist],
                ["#f87171", "Rejected", s.rejected],
              ] as const
            ).map(([c, l, n]) => (
              <li key={l} className="flex items-center gap-1.5">
                <span
                  className="size-2 rounded-sm"
                  style={{ background: c }}
                  aria-hidden
                />
                {l}{" "}
                <span className="tabular-nums text-[var(--og-paper-text)]">
                  {n}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-5 text-xs font-medium text-[var(--og-paper-muted)]">
            Attendance vs confirmed
          </p>
          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-[color-mix(in_srgb,currentColor_12%,transparent)]">
            <div
              className="h-full rounded-full bg-emerald-400 transition-[width] duration-500"
              style={{ width: `${s.attendanceRate ?? 0}%` }}
            />
          </div>
          <p className="mt-1.5 text-xs text-[var(--og-paper-muted)]">
            {s.confirmedCheckedIn} of {s.confirmed} confirmed checked in
            {s.walkIns > 0 &&
              ` · plus ${s.walkIns} walk-in${s.walkIns === 1 ? "" : "s"}`}
          </p>
        </Chart>

        <Breakdown title="By department" rows={data.departments} />
        <Breakdown title="By year" rows={data.years} />
      </div>

      <ParticipantTable
        people={data.participants}
        eventName={eventName}
        busy={busy}
        onCheckIn={(p) => void checkIn({ registration_id: p.id })}
        onUndo={undo}
      />

      {data.log && (
        <section aria-labelledby="audit-h">
          <h2 id="audit-h" className="mb-3 text-sm font-semibold">
            Check-in history
          </h2>
          {data.log.length === 0 ? (
            <p className="text-sm text-[var(--og-muted)]">
              No check-in activity yet.
            </p>
          ) : (
            <ol className="og-paper divide-y divide-[var(--og-paper-line)] rounded-xl text-sm">
              {data.log.map((l) => (
                <li
                  key={l.id}
                  className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-4 py-2"
                >
                  <time className="w-28 shrink-0 font-mono text-xs text-[var(--og-paper-muted)]">
                    {dateTime(l.created_at)}
                  </time>
                  <span
                    className={
                      l.action === "rejected_scan"
                        ? "text-red-300"
                        : l.action === "duplicate_scan" || l.action === "remove"
                          ? "text-amber-300"
                          : ""
                    }
                  >
                    {LOG_LABEL[l.action] ?? l.action}
                  </span>
                  {l.name && <span className="font-medium">{l.name}</span>}
                  {l.detail && (
                    <span className="text-xs text-[var(--og-paper-muted)]">
                      {l.detail}
                    </span>
                  )}
                </li>
              ))}
            </ol>
          )}
        </section>
      )}
    </div>
  );
}

function Meter({
  label,
  value,
  detail,
  tone,
}: {
  label: string;
  value: number | null;
  detail: string;
  tone?: "att";
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between text-sm">
        <span className="font-medium">{label}</span>
        <span className="tabular-nums text-[var(--og-muted)]">
          {value == null ? "—" : `${value}%`}
        </span>
      </div>
      <div
        className="mt-2 h-2 overflow-hidden rounded-full bg-[color-mix(in_srgb,currentColor_12%,transparent)]"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value ?? undefined}
      >
        <div
          className={`h-full rounded-full transition-[width] duration-500 ${tone === "att" ? "bg-emerald-400" : "bg-[#6d5ee8]"}`}
          style={{ width: `${value ?? 0}%` }}
        />
      </div>
      <p className="mt-1.5 text-xs text-[var(--og-muted)]">{detail}</p>
    </div>
  );
}

function Chart({
  title,
  empty,
  children,
}: {
  title: string;
  empty: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="og-paper rounded-xl p-4">
      <h2 className="mb-3 text-sm font-semibold">{title}</h2>
      {empty ? (
        <p className="py-10 text-center text-sm text-[var(--og-paper-muted)]">
          No registrations yet.
        </p>
      ) : (
        children
      )}
    </section>
  );
}

function Breakdown({
  title,
  rows,
}: {
  title: string;
  rows: Live["departments"];
}) {
  const height = Math.max(120, rows.length * 34 + 40);
  return (
    <Chart title={title} empty={rows.length === 0}>
      <ResponsiveContainer width="100%" height={height}>
        <BarChart
          data={rows}
          layout="vertical"
          margin={{ top: 0, right: 12, left: 0, bottom: 0 }}
          barGap={2}
          barSize={10}
        >
          <CartesianGrid stroke="rgba(255,255,255,.06)" horizontal={false} />
          <XAxis
            type="number"
            tick={AXIS}
            tickLine={false}
            axisLine={false}
            allowDecimals={false}
          />
          <YAxis
            type="category"
            dataKey="label"
            tick={AXIS}
            tickLine={false}
            axisLine={false}
            width={84}
          />
          <Tooltip
            cursor={{ fill: "rgba(255,255,255,.03)" }}
            contentStyle={{
              background: "#17171e",
              border: "1px solid rgba(255,255,255,.12)",
              borderRadius: 8,
              fontSize: 12,
            }}
          />
          <Legend
            iconType="square"
            iconSize={8}
            wrapperStyle={{ fontSize: 12, color: "#a1a1ad" }}
          />
          <Bar
            dataKey="registered"
            name="Registered"
            fill={C_REG}
            radius={[0, 3, 3, 0]}
          />
          <Bar
            dataKey="attended"
            name="Checked in"
            fill={C_ATT}
            radius={[0, 3, 3, 0]}
          />
        </BarChart>
      </ResponsiveContainer>
    </Chart>
  );
}

function ParticipantTable({
  people,
  eventName,
  busy,
  onCheckIn,
  onUndo,
}: {
  people: Participant[];
  eventName: string;
  busy: string | null;
  onCheckIn: (p: Participant) => void;
  onUndo: (p: Participant) => void;
}) {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [att, setAtt] = useState("all");
  const [dept, setDept] = useState("all");
  const [year, setYear] = useState("all");
  const [page, setPage] = useState(0);

  const depts = useMemo(
    () =>
      [
        ...new Set(people.map((p) => p.department).filter(Boolean)),
      ].sort() as string[],
    [people]
  );
  const years = useMemo(
    () =>
      [
        ...new Set(people.map((p) => p.year).filter(Boolean)),
      ].sort() as number[],
    [people]
  );

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return people
      .filter(
        (p) =>
          (status === "all" || p.status === status) &&
          (att === "all" ||
            (att === "in" ? !!p.checked_in_at : !p.checked_in_at)) &&
          (dept === "all" || p.department === dept) &&
          (year === "all" || String(p.year) === year) &&
          (!s ||
            [p.name, p.email, p.roll_no].some((v) =>
              v?.toLowerCase().includes(s)
            ))
      )
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [people, q, status, att, dept, year]);

  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const current = Math.min(page, pages - 1);
  const shown = rows.slice(current * PAGE, current * PAGE + PAGE);
  const filter =
    (set: (v: string) => void) => (e: React.ChangeEvent<HTMLSelectElement>) => {
      set(e.target.value);
      setPage(0);
    };

  const exportCsv = () => {
    const out = [
      [
        "Name",
        "Roll number",
        "Email",
        "Department",
        "Year",
        "Registration",
        "Registered at",
        "Checked in at",
        "Check-in method",
      ],
      ...rows.map((p) => [
        p.name,
        p.roll_no,
        p.email,
        p.department,
        p.year,
        STATUS_LABEL[p.status],
        p.registered_at,
        p.checked_in_at,
        p.method,
      ]),
    ];
    const blob = new Blob(
      [out.map((r) => r.map(csvCell).join(",")).join("\n")],
      { type: "text/csv;charset=utf-8" }
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${eventName.replace(/[^\w-]+/g, "-").toLowerCase()}-live.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <section aria-labelledby="people-h" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="people-h" className="text-sm font-semibold">
          Participants{" "}
          <span className="font-normal text-[var(--og-muted)]">
            {rows.length} of {people.length}
          </span>
        </h2>
        <button
          type="button"
          className="og-ghost h-9 px-3 text-sm"
          onClick={exportCsv}
          disabled={!rows.length}
        >
          <Download className="size-4" aria-hidden />
          Export CSV
        </button>
      </div>
      <div className="flex flex-wrap gap-2 max-sm:grid max-sm:grid-cols-2">
        <label className="og-search w-full max-w-xs [&_input]:h-10 max-sm:col-span-2 max-sm:max-w-none">
          <span className="sr-only">Search participants</span>
          <input
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(0);
            }}
            placeholder="Name, roll number or email"
          />
          <Search className="size-3.5" aria-hidden />
        </label>
        <Select
          label="Registration"
          value={status}
          onChange={filter(setStatus)}
        >
          <option value="all">Any status</option>
          {(Object.keys(STATUS_LABEL) as Participant["status"][]).map((k) => (
            <option key={k} value={k}>
              {STATUS_LABEL[k]}
            </option>
          ))}
        </Select>
        <Select label="Attendance" value={att} onChange={filter(setAtt)}>
          <option value="all">Anyone</option>
          <option value="in">Checked in</option>
          <option value="out">Not checked in</option>
        </Select>
        <Select label="Department" value={dept} onChange={filter(setDept)}>
          <option value="all">All departments</option>
          {depts.map((d) => (
            <option key={d}>{d}</option>
          ))}
        </Select>
        <Select label="Year" value={year} onChange={filter(setYear)}>
          <option value="all">All years</option>
          {years.map((y) => (
            <option key={y} value={y}>
              Year {y}
            </option>
          ))}
        </Select>
      </div>

      <div className="relative og-paper overflow-x-auto rounded-xl">
        <table
          className="og-table w-full min-w-[860px] tbl-stack tbl-act"
          style={stackLabels([
            "Student",
            "Roll number",
            "Department",
            "Year",
            "Registration",
            "Attendance",
            "Registered",
            "",
          ])}
        >
          <thead>
            <tr>
              <th>Student</th>
              <th>Roll number</th>
              <th>Department</th>
              <th>Year</th>
              <th>Registration</th>
              <th>Attendance</th>
              <th>Registered</th>
              <th>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 ? (
              <tr>
                <td
                  colSpan={8}
                  className="py-10 text-center text-[var(--og-paper-muted)]"
                >
                  {people.length
                    ? "No one matches these filters."
                    : "No registrations yet."}
                </td>
              </tr>
            ) : (
              shown.map((p) => (
                <tr key={p.id}>
                  <td>
                    <span className="block font-medium">{p.name}</span>
                    <span className="block text-xs text-[var(--og-paper-muted)]">
                      {p.email}
                    </span>
                  </td>
                  <td className="font-mono text-xs">{p.roll_no ?? "—"}</td>
                  <td>{p.department ?? "—"}</td>
                  <td>{p.year ?? "—"}</td>
                  <td>
                    <span className={`og-pill ${STATUS_PILL[p.status]}`}>
                      {STATUS_LABEL[p.status]}
                    </span>
                  </td>
                  <td>
                    {p.checked_in_at ? (
                      <span className="text-sm text-emerald-300">
                        In · {time(p.checked_in_at)}
                        {p.method === "qr" && (
                          <span className="text-xs text-[var(--og-paper-muted)]">
                            {" "}
                            QR
                          </span>
                        )}
                      </span>
                    ) : (
                      <span className="text-sm text-[var(--og-paper-muted)]">
                        Not yet
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap text-xs text-[var(--og-paper-muted)]">
                    {dateTime(p.registered_at)}
                  </td>
                  <td className="text-right">
                    {p.checked_in_at ? (
                      <button
                        type="button"
                        className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-xs text-[var(--og-paper-muted)] hover:bg-white/5 hover:text-[var(--og-paper-text)] disabled:opacity-40"
                        disabled={busy !== null}
                        onClick={() => onUndo(p)}
                      >
                        <Undo2 className="size-3.5" aria-hidden />
                        Undo
                      </button>
                    ) : p.status === "confirmed" ? (
                      <button
                        type="button"
                        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--og-paper-line)] px-2 text-xs hover:border-white/25 disabled:opacity-40"
                        disabled={busy !== null}
                        onClick={() => onCheckIn(p)}
                      >
                        <UserCheck className="size-3.5" aria-hidden />
                        Check in
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <nav
          aria-label="Pages"
          className="flex items-center justify-end gap-2 text-sm"
        >
          <button
            type="button"
            className="og-ghost h-8 px-3"
            disabled={current === 0}
            onClick={() => setPage(current - 1)}
          >
            Previous
          </button>
          <span className="tabular-nums text-[var(--og-muted)]">
            {current + 1} / {pages}
          </span>
          <button
            type="button"
            className="og-ghost h-8 px-3"
            disabled={current >= pages - 1}
            onClick={() => setPage(current + 1)}
          >
            Next
          </button>
        </nav>
      )}
    </section>
  );
}

function Select({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  children: React.ReactNode;
}) {
  return (
    <label>
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={onChange}
        className="og-input h-10 w-auto max-sm:w-full"
      >
        {children}
      </select>
    </label>
  );
}
