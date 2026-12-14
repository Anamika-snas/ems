"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { inr, semesterLabel, type ClubFacts } from "@/lib/admin/governance";
import { REVIEW_STATUS_LABEL } from "@/lib/admin/semester-review";
import {
  Alert,
  Loading,
  NeedsMigration,
  Pill,
  Stats,
  Table,
  SemesterPicker,
  currentSemester,
  inputCls,
  num,
  send,
  useApi,
  when,
  type Tone,
} from "./kit";

type Review = {
  id: string;
  club_id: string;
  semester: string;
  snapshot: Partial<ClubFacts>;
  achievements: string;
  recruitment: string;
  major_activities: string;
  challenges: string;
  next_plans: string;
  budget_notes: string;
  photos: { url: string; caption: string }[];
  status: string;
  remarks: string | null;
  history: {
    at: string;
    by: string;
    action: string;
    remarks?: string | null;
  }[];
  submitted_at: string | null;
};
type Row = {
  club_id: string;
  name: string;
  facts: ClubFacts;
  review: Review | null;
  status: string;
};

const TONE: Record<string, Tone> = {
  not_started: "muted",
  draft: "muted",
  submitted: "warn",
  changes_requested: "info",
  approved: "ok",
};

/**
 * Semester reviews: one row per club with its report status. Open a report
 * to read it next to the numbers EMS recorded, then approve, ask for
 * corrections or add remarks. Faculty see their clubs and may add remarks.
 */
export function SemesterReviews({ canDecide = true }: { canDecide?: boolean }) {
  const [semester, setSemester] = useState(currentSemester);
  const api = useApi<{ available: boolean; rows: Row[] }>(
    `/api/oversight/semester-reviews?semester=${semester}`
  );
  const [open, setOpen] = useState<string | null>(null);

  if (api.error) return <Alert>{api.error}</Alert>;
  if (!api.data) return <Loading />;
  if (!api.data.available)
    return <NeedsMigration file="20261217010000_admin_operations.sql" />;
  const rows = api.data.rows;
  const count = (s: string) => rows.filter((r) => r.status === s).length;

  return (
    <div className="flex flex-col gap-6">
      <SemesterPicker value={semester} onChange={setSemester} />
      <Stats
        items={[
          { label: "Clubs", value: num(rows.length) },
          {
            label: "Not submitted",
            value: num(count("not_started") + count("draft")),
            tone: count("not_started") + count("draft") ? "warn" : undefined,
          },
          {
            label: "Waiting review",
            value: num(count("submitted")),
            tone: count("submitted") ? "warn" : undefined,
          },
          { label: "Sent back", value: num(count("changes_requested")) },
          { label: "Approved", value: num(count("approved")), tone: "ok" },
        ]}
      />
      <Table
        head={[
          "Club",
          "Report",
          "Submitted",
          "Events",
          "Participants",
          "Attendance",
          "",
        ]}
        isEmpty={!rows.length}
      >
        {rows.map((r) => (
          <tr key={r.club_id}>
            <td className="font-medium text-[var(--dz-text)]">{r.name}</td>
            <td>
              <Pill tone={TONE[r.status]}>{REVIEW_STATUS_LABEL[r.status]}</Pill>
            </td>
            <td className="whitespace-nowrap text-xs text-[var(--dz-muted)]">
              {r.review?.submitted_at ? when(r.review.submitted_at) : "—"}
            </td>
            <td className="tabular-nums">{r.facts.events}</td>
            <td className="tabular-nums">{num(r.facts.registrations)}</td>
            <td className="tabular-nums">
              {r.facts.registrations
                ? `${Math.round((r.facts.attended / r.facts.registrations) * 100)}%`
                : "—"}
            </td>
            <td className="text-right">
              {r.review && r.status !== "draft" && (
                <button
                  type="button"
                  onClick={() => setOpen(open === r.club_id ? null : r.club_id)}
                  className="text-xs text-[var(--dz-accent)] hover:underline"
                >
                  {open === r.club_id ? "Close" : "Open report"}
                </button>
              )}
            </td>
          </tr>
        ))}
      </Table>
      {open && (
        <ReportView
          key={open}
          row={rows.find((r) => r.club_id === open)!}
          semester={semester}
          canDecide={canDecide}
          onDone={() => {
            setOpen(null);
            void api.reload();
          }}
        />
      )}
    </div>
  );
}

function ReportView({
  row,
  semester,
  canDecide,
  onDone,
}: {
  row: Row;
  semester: string;
  canDecide: boolean;
  onDone: () => void;
}) {
  const r = row.review!;
  const s = { ...row.facts, ...r.snapshot } as ClubFacts;
  const [remarks, setRemarks] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const act = async (action: "approve" | "request_changes" | "remark") => {
    setBusy(true);
    setErr(null);
    const res = await send("/api/oversight/semester-reviews", "PATCH", {
      id: r.id,
      action,
      ...(remarks.trim() ? { remarks: remarks.trim() } : {}),
    });
    setBusy(false);
    if (!res.ok) return setErr(res.error ?? "Could not save.");
    onDone();
  };
  const text: [string, string][] = [
    ["Major activities", r.major_activities],
    ["Achievements", r.achievements],
    ["Recruitment", r.recruitment],
    ["Budget use", r.budget_notes],
    ["Challenges", r.challenges],
    ["Plans for next semester", r.next_plans],
  ];
  return (
    <article className="rounded-xl border border-[var(--dz-border)] p-5">
      <h3 className="text-base font-semibold text-[var(--dz-text)]">
        {row.name} · {semesterLabel(semester)}
      </h3>
      <p className="mb-4 text-xs text-[var(--dz-muted)]">
        Numbers are from EMS, frozen when the club submitted.
      </p>
      <Stats
        items={[
          { label: "Events held", value: s.events },
          { label: "Participants", value: num(s.registrations) },
          { label: "Checked in", value: num(s.attended) },
          { label: "Members", value: num(s.members) },
          { label: "Certificates", value: num(s.certificates) },
          {
            label: "Budget used",
            value: s.budget_allocated
              ? `${inr(s.budget_spent)} / ${inr(s.budget_allocated)}`
              : "—",
          },
        ]}
      />
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        {text.map(([k, v]) => (
          <section key={k}>
            <h4 className="text-xs font-medium text-[var(--dz-muted)]">{k}</h4>
            <p className="mt-1 whitespace-pre-line text-sm text-[var(--dz-text)]">
              {v || "—"}
            </p>
          </section>
        ))}
      </div>
      {r.photos.length > 0 && (
        <div className="mt-5 grid grid-cols-3 gap-2 sm:grid-cols-6">
          {r.photos.map((p) => (
            <a
              key={p.url}
              href={p.url}
              target="_blank"
              rel="noreferrer"
              title={p.caption}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={p.url}
                alt={p.caption || "Event photo"}
                className="aspect-square w-full rounded-md object-cover"
              />
            </a>
          ))}
        </div>
      )}
      {r.history.length > 0 && (
        <details className="mt-5 text-xs text-[var(--dz-muted)]">
          <summary className="cursor-pointer">History</summary>
          <ol className="mt-1 space-y-0.5">
            {r.history.map((h, i) => (
              <li key={i}>
                {when(h.at)} · {h.action.replace(/_/g, " ")} · {h.by}
                {h.remarks ? ` · ${h.remarks}` : ""}
              </li>
            ))}
          </ol>
        </details>
      )}
      <div className="mt-5 grid gap-3 border-t border-[var(--dz-border)] pt-4">
        {r.remarks && (
          <p className="text-sm text-[var(--dz-muted)]">
            Last remarks: {r.remarks}
          </p>
        )}
        <label className="grid gap-1 text-sm">
          <span className="text-xs text-[var(--dz-muted)]">
            Remarks to the club
          </span>
          <textarea
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            rows={3}
            maxLength={2000}
            className={`${inputCls} h-auto py-2`}
          />
        </label>
        {err && <Alert>{err}</Alert>}
        <div className="flex flex-wrap gap-2">
          {canDecide && r.status === "submitted" && (
            <>
              <Button size="sm" onClick={() => act("approve")} disabled={busy}>
                Approve report
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => act("request_changes")}
                disabled={busy || !remarks.trim()}
              >
                Ask for corrections
              </Button>
            </>
          )}
          <Button
            size="sm"
            variant="ghost"
            onClick={() => act("remark")}
            disabled={busy || !remarks.trim()}
          >
            Add remark only
          </Button>
        </div>
      </div>
    </article>
  );
}
