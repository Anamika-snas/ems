"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  DEFAULT_WEIGHTS,
  METRICS,
  inr,
  scoreClubs,
  semesterLabel,
  type ClubFacts,
  type MetricKey,
  type Weights,
} from "@/lib/admin/governance";
import {
  Alert,
  Loading,
  Pill,
  Section,
  SemesterPicker,
  Table,
  currentSemester,
  num,
  useApi,
} from "./kit";

type Perf = {
  semester: string;
  previous: string;
  facts: ClubFacts[];
  prevFacts: ClubFacts[];
  departments: { label: string; registered: number; attended: number }[];
  trend: {
    month: string;
    events: number;
    registrations: number;
    attended: number;
  }[];
};

const KEY = "ems.admin.perfWeights";
const AXIS = { fontSize: 11, fill: "var(--dz-muted)" };
const C1 = "#6d5ee8";
const C2 = "#34d399";
const C3 = "#f59e0b";

/** Names in text colour; the swatch already shows the series colour. */
const legendText = (name: string) => (
  <span className="text-[var(--dz-text)]">{name}</span>
);

/**
 * Club performance from recorded activity only. Each metric is scaled
 * against the best club this semester (best = 100%), weighted by the
 * admin's weights, and shown in full so the ranking can be checked.
 */
export function ClubPerformance() {
  const focus = useSearchParams().get("club");
  const [semester, setSemester] = useState(currentSemester);
  const api = useApi<Perf>(`/api/oversight/performance?semester=${semester}`);
  const [weights, setWeights] = useState<Weights>(DEFAULT_WEIGHTS);
  const [compare, setCompare] = useState<string[]>(focus ? [focus] : []);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (saved) setWeights({ ...DEFAULT_WEIGHTS, ...saved });
    } catch {
      /* keep defaults */
    }
  }, []);
  const setWeight = (k: MetricKey, v: number) => {
    const next = { ...weights, [k]: v };
    setWeights(next);
    localStorage.setItem(KEY, JSON.stringify(next));
  };

  const scored = useMemo(
    () => scoreClubs(api.data?.facts ?? [], weights),
    [api.data, weights]
  );
  const prevScore = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of scoreClubs(api.data?.prevFacts ?? [], weights))
      m.set(c.club_id, c.score);
    return m;
  }, [api.data, weights]);

  if (api.error) return <Alert>{api.error}</Alert>;
  if (!api.data) return <Loading />;
  const inactive = scored.filter((c) => c.inactive);
  const picked = scored.filter((c) => compare.includes(c.club_id));
  const total = METRICS.reduce((s, m) => s + (weights[m.key] || 0), 0);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center gap-3">
        <SemesterPicker value={semester} onChange={setSemester} />
        <span className="text-xs text-[var(--dz-muted)]">
          Compared with {semesterLabel(api.data.previous)}. Only events that
          have ended count.
        </span>
      </div>

      <Section title="How the score works">
        <p className="mb-3 max-w-3xl text-sm text-[var(--dz-muted)]">
          For each metric a club gets the share of the best club&apos;s value
          (the best club scores 100%; attendance is its own rate). Those shares
          are averaged with the weights below. Change a weight and the table
          updates. Weights are saved in this browser.
        </p>
        <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-4">
          {METRICS.map((m) => (
            <label key={m.key} className="grid content-start gap-1.5 text-sm">
              <span className="flex justify-between text-xs text-[var(--dz-muted)]">
                <span className="text-[var(--dz-text)]">{m.label}</span>
                <span className="tabular-nums">
                  {weights[m.key]} ·{" "}
                  {total
                    ? Math.round(((weights[m.key] || 0) / total) * 100)
                    : 0}
                  %
                </span>
              </span>
              <input
                type="range"
                className="h-4 w-full cursor-pointer accent-[var(--dz-accent)]"
                min={0}
                max={50}
                step={5}
                value={weights[m.key]}
                onChange={(e) => setWeight(m.key, Number(e.target.value))}
                aria-describedby={`help-${m.key}`}
              />
              <span
                id={`help-${m.key}`}
                className="text-xs text-[var(--dz-faint)]"
              >
                {m.help}
              </span>
            </label>
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            setWeights(DEFAULT_WEIGHTS);
            localStorage.removeItem(KEY);
          }}
          className="mt-3 text-xs text-[var(--dz-accent)] hover:underline"
        >
          Reset to default weights
        </button>
      </Section>

      <Section title="Clubs">
        <Table
          head={[
            "",
            "Club",
            "Score",
            "Change",
            "Events",
            "Joined",
            "Attendance",
            "Members",
            "Posts",
            "Winners + certs",
            "Budget used",
          ]}
          isEmpty={!scored.length}
        >
          {scored.map((c, i) => {
            const prev = prevScore.get(c.club_id);
            const diff = prev === undefined ? null : c.score - prev;
            return (
              <tr
                key={c.club_id}
                className={
                  c.club_id === focus ? "bg-[var(--dz-surface-1)]" : ""
                }
              >
                <td>
                  <input
                    type="checkbox"
                    aria-label={`Compare ${c.name}`}
                    checked={compare.includes(c.club_id)}
                    onChange={(e) =>
                      setCompare((xs) =>
                        e.target.checked
                          ? [...xs, c.club_id].slice(-4)
                          : xs.filter((x) => x !== c.club_id)
                      )
                    }
                  />
                </td>
                <td>
                  <span className="mr-2 text-xs tabular-nums text-[var(--dz-faint)]">
                    {i + 1}
                  </span>
                  <span className="font-medium text-[var(--dz-text)]">
                    {c.name}
                  </span>
                  {c.inactive && (
                    <span className="ml-2">
                      <Pill tone="warn">Inactive</Pill>
                    </span>
                  )}
                </td>
                <td className="font-semibold tabular-nums text-[var(--dz-text)]">
                  {c.score}
                </td>
                <td
                  className={`tabular-nums text-xs ${diff === null ? "" : diff > 0 ? "text-[var(--dz-ok)]" : diff < 0 ? "text-[var(--dz-err)]" : "text-[var(--dz-muted)]"}`}
                >
                  {diff === null ? "—" : diff > 0 ? `+${diff}` : diff}
                </td>
                <td className="tabular-nums">{c.events}</td>
                <td className="tabular-nums">{num(c.registrations)}</td>
                <td className="tabular-nums">
                  {c.registrations
                    ? `${Math.round((c.attended / c.registrations) * 100)}%`
                    : "—"}
                </td>
                <td className="tabular-nums">{num(c.members)}</td>
                <td className="tabular-nums">{c.activity_posts}</td>
                <td className="tabular-nums">
                  {c.winners_declared + c.certificates}
                </td>
                <td className="whitespace-nowrap text-xs tabular-nums text-[var(--dz-muted)]">
                  {c.budget_allocated
                    ? `${inr(c.budget_spent)} of ${inr(c.budget_allocated)}`
                    : "—"}
                </td>
              </tr>
            );
          })}
        </Table>
        <p className="mt-2 text-xs text-[var(--dz-muted)]">
          Tick up to four clubs to compare them. &ldquo;Inactive&rdquo; means no
          events held and no updates posted this semester.
        </p>
      </Section>

      {picked.length > 0 && (
        <Section title="Comparison (share of the best club, %)">
          <div className="h-72 w-full">
            <ResponsiveContainer>
              <BarChart
                data={METRICS.filter((m) => weights[m.key] > 0).map((m) => ({
                  metric: m.label,
                  ...Object.fromEntries(
                    picked.map((c) => [
                      c.name,
                      Math.round(c.parts[m.key] * 100),
                    ])
                  ),
                }))}
              >
                <CartesianGrid vertical={false} stroke="var(--dz-border)" />
                <XAxis dataKey="metric" tick={AXIS} interval={0} />
                <YAxis tick={AXIS} domain={[0, 100]} width={32} />
                <Tooltip
                  contentStyle={{
                    background: "var(--dz-surface-2)",
                    border: "1px solid var(--dz-border)",
                    fontSize: 12,
                  }}
                />
                <Legend
                  wrapperStyle={{ fontSize: 12 }}
                  formatter={legendText}
                />
                {picked.map((c, i) => (
                  <Bar
                    key={c.club_id}
                    dataKey={c.name}
                    fill={[C1, C2, C3, "#60a5fa"][i]}
                    radius={[3, 3, 0, 0]}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Section>
      )}

      <div className="grid gap-8 lg:grid-cols-2">
        <Section title="Participation trend (12 months)">
          {api.data.trend.length === 0 ? (
            <p className="text-sm text-[var(--dz-muted)]">
              No events in the last 12 months.
            </p>
          ) : (
            <div className="h-64">
              <ResponsiveContainer>
                <LineChart data={api.data.trend}>
                  <CartesianGrid vertical={false} stroke="var(--dz-border)" />
                  <XAxis dataKey="month" tick={AXIS} />
                  <YAxis tick={AXIS} width={36} />
                  <Tooltip
                    contentStyle={{
                      background: "var(--dz-surface-2)",
                      border: "1px solid var(--dz-border)",
                      fontSize: 12,
                    }}
                  />
                  <Legend
                    wrapperStyle={{ fontSize: 12 }}
                    formatter={legendText}
                  />
                  <Line
                    dataKey="registrations"
                    name="Confirmed"
                    stroke={C1}
                    dot={false}
                    strokeWidth={2}
                  />
                  <Line
                    dataKey="attended"
                    name="Checked in"
                    stroke={C2}
                    dot={false}
                    strokeWidth={2}
                  />
                  <Line
                    dataKey="events"
                    name="Events"
                    stroke={C3}
                    dot={false}
                    strokeWidth={2}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </Section>
        <Section title="Participation by branch (this semester)">
          {api.data.departments.length === 0 ? (
            <p className="text-sm text-[var(--dz-muted)]">
              No registrations for events held this semester.
            </p>
          ) : (
            <div className="h-64">
              <ResponsiveContainer>
                <BarChart
                  data={api.data.departments.slice(0, 10)}
                  layout="vertical"
                  margin={{ left: 8 }}
                >
                  <CartesianGrid horizontal={false} stroke="var(--dz-border)" />
                  <XAxis type="number" tick={AXIS} />
                  <YAxis
                    type="category"
                    dataKey="label"
                    tick={AXIS}
                    width={64}
                  />
                  <Tooltip
                    contentStyle={{
                      background: "var(--dz-surface-2)",
                      border: "1px solid var(--dz-border)",
                      fontSize: 12,
                    }}
                  />
                  <Legend
                    wrapperStyle={{ fontSize: 12 }}
                    formatter={legendText}
                  />
                  <Bar
                    dataKey="registered"
                    name="Registered"
                    fill={C1}
                    radius={[0, 3, 3, 0]}
                  />
                  <Bar
                    dataKey="attended"
                    name="Checked in"
                    fill={C2}
                    radius={[0, 3, 3, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Section>
      </div>

      {inactive.length > 0 && (
        <Section title={`Inactive clubs · ${inactive.length}`}>
          <p className="text-sm text-[var(--dz-muted)]">
            {inactive.map((c) => c.name).join(", ")}
          </p>
        </Section>
      )}
    </div>
  );
}
