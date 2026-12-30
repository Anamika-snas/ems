/**
 * lib/admin/governance.ts
 *
 * Rules the admin console shares between its API routes and its screens:
 * club statuses, semesters, the transparent club score, and timetable
 * clashes. Pure functions only; no database access here.
 */

import { reportPeriods, type Period } from "@/lib/reports/college-report";

// ── Club status ────────────────────────────────────────────────────────────

export const CLUB_STATUSES = [
  "active",
  "inactive",
  "pending_approval",
  "under_review",
  "suspended",
  "archived",
] as const;
export type ClubStatus = (typeof CLUB_STATUSES)[number];

export const CLUB_STATUS_LABEL: Record<ClubStatus, string> = {
  active: "Active",
  inactive: "Inactive",
  pending_approval: "Pending approval",
  under_review: "Under review",
  suspended: "Suspended",
  archived: "Archived",
};

export const CLUB_STATUS_TONE: Record<
  ClubStatus,
  "ok" | "warn" | "err" | "muted"
> = {
  active: "ok",
  inactive: "muted",
  pending_approval: "warn",
  under_review: "warn",
  suspended: "err",
  archived: "muted",
};

/** Statuses that need a written reason. */
export const CLUB_STATUS_NEEDS_REASON: ClubStatus[] = [
  "suspended",
  "archived",
  "under_review",
];

/** Only an active club is public and can sign in. */
export const clubIsLive = (s: string | null | undefined) => s === "active";

/** Read a club row's status, falling back to is_active before the migration. */
export function clubStatusOf(row: {
  status?: string | null;
  is_active?: boolean | null;
}): ClubStatus {
  if (row.status && (CLUB_STATUSES as readonly string[]).includes(row.status))
    return row.status as ClubStatus;
  return row.is_active === false ? "inactive" : "active";
}

// ── Semesters ──────────────────────────────────────────────────────────────

/** Odd (Jul–Dec) and even (Jan–Jun) semesters, newest first. */
export function semesters(now = new Date()): Period[] {
  return reportPeriods(now)
    .filter((p) => !p.key.startsWith("ay-"))
    .sort((a, b) => b.from.localeCompare(a.from));
}

/** The semester a date falls in, e.g. "odd-2026" for 2026-09-10. */
export function semesterOf(iso: string | Date): string {
  const d = new Date(iso);
  // Judge by the date in India so 31 Dec 23:30 IST stays in the odd semester.
  const ist = new Date(d.getTime() + 5.5 * 3600_000);
  const y = ist.getUTCFullYear();
  const m = ist.getUTCMonth(); // 0 = Jan
  return m >= 6 ? `odd-${y}` : `even-${y - 1}`;
}

export function semesterLabel(key: string): string {
  const [half, y] = key.split("-");
  const start = Number(y);
  if (!start || (half !== "odd" && half !== "even")) return key;
  const ay = `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
  return half === "odd" ? `Odd ${ay} (Jul–Dec)` : `Even ${ay} (Jan–Jun)`;
}

export function semesterRange(
  key: string
): { from: string; to: string } | null {
  const [half, y] = key.split("-");
  const start = Number(y);
  if (!start) return null;
  if (half === "odd") return { from: `${start}-07-01`, to: `${start}-12-31` };
  if (half === "even")
    return { from: `${start + 1}-01-01`, to: `${start + 1}-06-30` };
  return null;
}

// ── Club performance ───────────────────────────────────────────────────────
//
// Every number comes from rows EMS already holds. The score is a weighted
// sum of per-metric percentages against the best club in the same period,
// so it is relative, explainable and reproducible. The admin can change the
// weights on screen; a weight of 0 drops a metric.

export type ClubFacts = {
  club_id: string;
  name: string;
  events: number;
  registrations: number;
  attended: number;
  members: number;
  activity_posts: number;
  winners_declared: number;
  certificates: number;
  collaborations: number;
  budget_allocated: number;
  budget_spent: number;
};

export const METRICS = [
  {
    key: "events",
    label: "Events held",
    help: "Approved events that ended in the period.",
  },
  {
    key: "participation",
    label: "Participation",
    help: "Confirmed registrations across those events.",
  },
  {
    key: "attendance",
    label: "Attendance rate",
    help: "Checked in ÷ confirmed registrations.",
  },
  {
    key: "members",
    label: "Active members",
    help: "Students who joined from the club page by the end of the period.",
  },
  {
    key: "engagement",
    label: "Updates posted",
    help: "Activity feed posts published in the period.",
  },
  {
    key: "outcomes",
    label: "Recognition",
    help: "Winners declared + certificates issued (not revoked).",
  },
  {
    key: "collaboration",
    label: "Collaboration",
    help: "Not recorded by EMS yet (no co-host field), so it is 0 for every club. Keep its weight at 0.",
  },
] as const;
export type MetricKey = (typeof METRICS)[number]["key"];
export type Weights = Record<MetricKey, number>;

export const DEFAULT_WEIGHTS: Weights = {
  events: 25,
  participation: 25,
  attendance: 20,
  members: 10,
  engagement: 10,
  outcomes: 10,
  collaboration: 0,
};

export function rawMetrics(f: ClubFacts): Record<MetricKey, number> {
  return {
    events: f.events,
    participation: f.registrations,
    attendance: f.registrations ? f.attended / f.registrations : 0,
    members: f.members,
    engagement: f.activity_posts,
    outcomes: f.winners_declared + f.certificates,
    collaboration: f.collaborations,
  };
}

export type ScoredClub = ClubFacts & {
  raw: Record<MetricKey, number>;
  parts: Record<MetricKey, number>;
  score: number;
  inactive: boolean;
};

/**
 * Score each club 0–100. Each metric is scaled against the best value in
 * the list (best = 100%), then weighted. Attendance rate is already 0–1.
 * A club with no events and no posts in the period is flagged inactive.
 */
export function scoreClubs(facts: ClubFacts[], weights: Weights): ScoredClub[] {
  const raws = facts.map(rawMetrics);
  const keys = METRICS.map((m) => m.key);
  const best = Object.fromEntries(
    keys.map((k) => [k, Math.max(0, ...raws.map((r) => r[k]))])
  ) as Record<MetricKey, number>;
  const total = keys.reduce((s, k) => s + Math.max(0, weights[k] ?? 0), 0);

  return facts
    .map((f, i) => {
      const raw = raws[i];
      const parts = Object.fromEntries(
        keys.map((k) => {
          const scale = k === "attendance" ? 1 : best[k];
          return [k, scale > 0 ? Math.min(1, raw[k] / scale) : 0];
        })
      ) as Record<MetricKey, number>;
      const score = total
        ? keys.reduce(
            (s, k) => s + parts[k] * Math.max(0, weights[k] ?? 0),
            0
          ) / total
        : 0;
      return {
        ...f,
        raw,
        parts,
        score: Math.round(score * 100),
        inactive: f.events === 0 && f.activity_posts === 0,
      };
    })
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
}

// ── Timetable clashes ──────────────────────────────────────────────────────

export type Slot = {
  id: string;
  name: string;
  club?: string | null;
  venue?: string | null;
  start: string;
  end?: string | null;
};

export type Clash = {
  kind: "venue" | "duplicate";
  a: Slot;
  b: Slot;
};

const norm = (v?: string | null) =>
  (v ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const ms = (iso?: string | null) => (iso ? new Date(iso).getTime() : NaN);

/** End of a slot; events without an end are treated as two hours long. */
function endOf(s: Slot) {
  const e = ms(s.end);
  return Number.isFinite(e) && e > ms(s.start) ? e : ms(s.start) + 2 * 3600_000;
}

/**
 * Same venue with overlapping times, or the same event name at the same
 * start (a double submission). Pairs are reported once.
 */
export function findClashes(slots: Slot[]): Clash[] {
  const out: Clash[] = [];
  const sorted = [...slots]
    .filter((s) => Number.isFinite(ms(s.start)))
    .sort((a, b) => ms(a.start) - ms(b.start));
  for (let i = 0; i < sorted.length; i++) {
    const a = sorted[i];
    const aEnd = endOf(a);
    for (let j = i + 1; j < sorted.length; j++) {
      const b = sorted[j];
      if (ms(b.start) >= aEnd) break;
      if (
        norm(a.name) &&
        norm(a.name) === norm(b.name) &&
        a.start === b.start
      ) {
        out.push({ kind: "duplicate", a, b });
      } else if (norm(a.venue) && norm(a.venue) === norm(b.venue)) {
        out.push({ kind: "venue", a, b });
      }
    }
  }
  return out;
}

/** Do two time ranges overlap (end exclusive)? */
export function overlaps(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string
) {
  return ms(aStart) < ms(bEnd) && ms(bStart) < ms(aEnd);
}

// ── Money ──────────────────────────────────────────────────────────────────

export const inr = (n: number | null | undefined) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(n ?? 0));
