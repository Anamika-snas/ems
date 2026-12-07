"use client";

import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSession } from "next-auth/react";
import logger from "@/lib/logger";
import { useDemoRole } from "@/lib/demo";
import { sampleReport } from "@/lib/reports/sample-report";
import {
  reportPeriods,
  type CollegeReport,
  type Period,
} from "@/lib/reports/college-report";
import {
  downloadCollegeReport,
  reportDate,
} from "@/lib/excel/college-report-workbook";

const CUSTOM = "custom";

/**
 * Admin → Reports. Pick a semester or academic year (or any dates), see the
 * numbers, download one Excel file.
 */
export function CollegeReports({
  endpoint = "/api/admin/reports",
}: {
  /** /api/club/reports for a club's own events. */
  endpoint?: string;
} = {}) {
  const presets = useMemo(() => reportPeriods(), []);
  // Default: the current academic year.
  const [choice, setChoice] = useState(presets[0].key);
  const [custom, setCustom] = useState({
    from: presets[0].from,
    to: presets[0].to,
  });
  const period: Period =
    choice === CUSTOM
      ? { key: CUSTOM, label: `${custom.from} to ${custom.to}`, ...custom }
      : presets.find((p) => p.key === choice)!;

  const [report, setReport] = useState<CollegeReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Click-through demo (no sign-in): show sample numbers, not an error.
  const { status } = useSession();
  const demo = useDemoRole() !== null && status === "unauthenticated";

  // Only the latest request may update the screen.
  const latest = useRef(0);

  const load = useCallback(
    async (from: string, to: string) => {
      const run = ++latest.current;
      setLoading(true);
      setError(null);
      if (demo) {
        setReport(sampleReport(from));
        setLoading(false);
        return;
      }
      try {
        const res = await fetch(
          `${endpoint}?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
          { cache: "no-store" }
        );
        const body = await res.json().catch(() => ({}));
        if (run !== latest.current) return;
        if (!res.ok) throw new Error(body?.error ?? "Could not load report");
        setReport(body.data?.report ?? null);
      } catch (e) {
        if (run !== latest.current) return;
        setError(e instanceof Error ? e.message : "Could not load report");
        setReport(null);
      } finally {
        if (run === latest.current) setLoading(false);
      }
    },
    [demo, endpoint]
  );

  useEffect(() => {
    if (status === "loading") return; // wait to know demo vs signed in
    if (period.from && period.to && period.from <= period.to) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      void load(period.from, period.to);
    }
  }, [load, status, period.from, period.to]);

  const s = report?.summary;
  const maxBranch = Math.max(
    1,
    ...(report?.byBranch.map((b) => b.attendance) ?? [1])
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="report-period">Period</Label>
          <select
            id="report-period"
            value={choice}
            onChange={(e) => setChoice(e.target.value)}
            className="h-9 rounded-md border border-[var(--dz-border-strong)] bg-transparent px-2 text-sm text-[var(--dz-text)] [&>option]:bg-[var(--dz-surface-1)]"
          >
            {presets.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}
              </option>
            ))}
            <option value={CUSTOM}>Pick dates…</option>
          </select>
        </div>
        {choice === CUSTOM && (
          <>
            <div className="grid gap-1.5">
              <Label htmlFor="report-from">From</Label>
              <Input
                id="report-from"
                type="date"
                value={custom.from}
                onChange={(e) =>
                  setCustom((c) => ({ ...c, from: e.target.value }))
                }
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="report-to">To</Label>
              <Input
                id="report-to"
                type="date"
                value={custom.to}
                min={custom.from}
                onChange={(e) =>
                  setCustom((c) => ({ ...c, to: e.target.value }))
                }
              />
            </div>
          </>
        )}
        <Button
          className="sm:ml-auto"
          disabled={!report || loading || saving}
          onClick={async () => {
            if (!report) return;
            setSaving(true);
            try {
              await downloadCollegeReport(report, period);
            } catch (e) {
              logger.error("[reports] excel failed:", e);
              setError("Could not make the Excel file.");
            } finally {
              setSaving(false);
            }
          }}
        >
          {saving ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <Download className="size-4" aria-hidden />
          )}
          Download Excel
        </Button>
      </div>

      {error && (
        <p role="alert" className="text-sm text-[var(--dz-err)]">
          {error}
        </p>
      )}
      {demo && (
        <p className="rounded-lg border border-amber-300/30 bg-amber-300/10 px-3 py-2 text-sm text-[var(--dz-warn)]">
          Demo: these are sample numbers. Sign in as admin to see real college
          data.
        </p>
      )}
      {loading && (
        <p className="flex items-center gap-2 text-sm text-[var(--dz-muted)]">
          <Loader2 className="size-4 animate-spin" aria-hidden /> Building
          report…
        </p>
      )}

      {!loading && s && report && (
        <>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              ["Events held", s.events],
              ["Clubs active", s.clubs],
              ["Registrations", s.registrations],
              ["Attendance", s.attendance],
              ["Students reached", s.students],
              ["Winners", s.winners],
            ].map(([label, value]) => (
              <div
                key={label}
                className="rounded-xl border border-[var(--dz-border)] bg-[var(--dz-surface-2)] p-3"
              >
                <dt className="text-xs text-[var(--dz-muted)]">{label}</dt>
                <dd className="mt-1 text-2xl font-semibold tabular-nums text-[var(--dz-text)]">
                  {Number(value).toLocaleString("en-IN")}
                </dd>
              </div>
            ))}
          </dl>

          {s.events === 0 ? (
            <p className="text-sm text-[var(--dz-muted)]">
              No approved events in this period.
            </p>
          ) : (
            <>
              <div className="grid gap-5 lg:grid-cols-2">
                <Block title="Attendance by branch">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-[var(--dz-border)] text-left text-[var(--dz-muted)]">
                        <th className="p-2 font-medium">Branch</th>
                        <th className="p-2 font-medium">Attendance</th>
                        <th className="p-2 text-right font-medium">Students</th>
                        <th className="p-2 text-right font-medium">Winners</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.byBranch.map((b) => (
                        <tr
                          key={b.branch}
                          className="border-b border-[var(--dz-border)] last:border-0"
                        >
                          <td className="p-2 text-[var(--dz-text)]">
                            {b.branch}
                          </td>
                          <td className="p-2">
                            <div className="flex items-center gap-2">
                              <span
                                className="h-2 rounded-full bg-[var(--dz-accent,#8b7bff)]"
                                style={{
                                  width: `${(b.attendance / maxBranch) * 100}%`,
                                  minWidth: 2,
                                  maxWidth: 140,
                                }}
                                aria-hidden
                              />
                              <span className="tabular-nums">
                                {b.attendance}
                              </span>
                            </div>
                          </td>
                          <td className="p-2 text-right tabular-nums">
                            {b.students}
                          </td>
                          <td className="p-2 text-right tabular-nums">
                            {b.winners}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </Block>

                <Block title="By year of study">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-[var(--dz-border)] text-left text-[var(--dz-muted)]">
                        <th className="p-2 font-medium">Year</th>
                        <th className="p-2 text-right font-medium">
                          Attendance
                        </th>
                        <th className="p-2 text-right font-medium">Students</th>
                        <th className="p-2 text-right font-medium">Winners</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.byYear.map((y) => (
                        <tr
                          key={y.year}
                          className="border-b border-[var(--dz-border)] last:border-0"
                        >
                          <td className="p-2 text-[var(--dz-text)]">
                            {y.year}
                          </td>
                          <td className="p-2 text-right tabular-nums">
                            {y.attendance}
                          </td>
                          <td className="p-2 text-right tabular-nums">
                            {y.students}
                          </td>
                          <td className="p-2 text-right tabular-nums">
                            {y.winners}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </Block>
              </div>

              <Block title={`Events (${report.events.length})`}>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[var(--dz-border)] text-left text-[var(--dz-muted)]">
                      <th className="p-2 font-medium">Event</th>
                      <th className="p-2 font-medium">Date</th>
                      <th className="p-2 font-medium">Club</th>
                      <th className="p-2 text-right font-medium">Registered</th>
                      <th className="p-2 text-right font-medium">Attended</th>
                      <th className="p-2 text-right font-medium">Winners</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.events.map((e) => (
                      <tr
                        key={e.id}
                        className="border-b border-[var(--dz-border)] last:border-0"
                      >
                        <td className="max-w-[260px] truncate p-2 text-[var(--dz-text)]">
                          {e.name}
                        </td>
                        <td className="whitespace-nowrap p-2 text-[var(--dz-muted)]">
                          {reportDate(e.date)}
                        </td>
                        <td className="p-2 text-[var(--dz-muted)]">{e.club}</td>
                        <td className="p-2 text-right tabular-nums">
                          {e.registrations}
                        </td>
                        <td className="p-2 text-right tabular-nums">
                          {e.attended || (
                            <span className="text-[var(--dz-warn)]">
                              not sent
                            </span>
                          )}
                        </td>
                        <td className="p-2 text-right tabular-nums">
                          {e.winners}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Block>

              <Block title="By club">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[var(--dz-border)] text-left text-[var(--dz-muted)]">
                      <th className="p-2 font-medium">Club</th>
                      <th className="p-2 text-right font-medium">Events</th>
                      <th className="p-2 text-right font-medium">Attendance</th>
                      <th className="p-2 text-right font-medium">Winners</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.byClub.map((c) => (
                      <tr
                        key={c.club}
                        className="border-b border-[var(--dz-border)] last:border-0"
                      >
                        <td className="p-2 text-[var(--dz-text)]">{c.club}</td>
                        <td className="p-2 text-right tabular-nums">
                          {c.events}
                        </td>
                        <td className="p-2 text-right tabular-nums">
                          {c.attendance}
                        </td>
                        <td className="p-2 text-right tabular-nums">
                          {c.winners}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Block>
            </>
          )}
        </>
      )}
    </div>
  );
}

function Block({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="font-semibold text-[var(--dz-text)]">{title}</h3>
      <div className="max-h-[420px] overflow-auto rounded-xl border border-[var(--dz-border)]">
        {children}
      </div>
    </section>
  );
}
