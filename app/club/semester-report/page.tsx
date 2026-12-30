"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { clubApi, shortDate } from "@/components/club/clubApi";
import {
  inr,
  semesterLabel,
  semesters,
  semesterOf,
  type ClubFacts,
} from "@/lib/admin/governance";
import { REQUIRED, REVIEW_STATUS_LABEL } from "@/lib/admin/semester-review";
import { readSessionState, useSessionState } from "@/lib/session-state";

type Review = {
  id: string;
  status: string;
  remarks: string | null;
  submitted_at: string | null;
  achievements: string;
  recruitment: string;
  major_activities: string;
  challenges: string;
  next_plans: string;
  budget_notes: string;
  photos: { url: string; caption: string }[];
};
type Data = {
  available: boolean;
  review: Review | null;
  facts: ClubFacts | null;
};

const FIELDS: { key: keyof Review; label: string; hint: string }[] = [
  {
    key: "major_activities",
    label: "Major activities",
    hint: "What the club did this semester.",
  },
  {
    key: "achievements",
    label: "Achievements",
    hint: "Prizes, recognitions, milestones.",
  },
  {
    key: "recruitment",
    label: "Recruitment",
    hint: "Drives held and people who joined.",
  },
  {
    key: "budget_notes",
    label: "Budget use",
    hint: "How the money was spent (the numbers are added for you).",
  },
  {
    key: "challenges",
    label: "Challenges faced",
    hint: "What was hard, and what help you need.",
  },
  {
    key: "next_plans",
    label: "Plans for next semester",
    hint: "Events and goals.",
  },
];

/**
 * End-of-semester report to the college. EMS fills in the numbers it
 * already knows; the club writes the rest, saves drafts, then submits.
 */
export default function SemesterReportPage() {
  const [semester, setSemester] = useSessionState("club:report:semester", () =>
    semesterOf(new Date())
  );
  const [data, setData] = useSessionState<Data | null>(
    `club:report:${semester}`,
    null
  );
  const [draft, setDraft] = useSessionState<Record<string, string>>(
    `club:report:${semester}:draft`,
    {}
  );
  const [photos, setPhotos] = useSessionState(
    `club:report:${semester}:photos`,
    ""
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const d = await clubApi<Data>(
        `/api/club/semester-review?semester=${semester}`
      );
      const written = (from: Data) => ({
        fields: Object.fromEntries(
          FIELDS.map((f) => [f.key, String(from.review?.[f.key] ?? "")])
        ),
        photos: (from.review?.photos ?? []).map((p) => p.url).join("\n"),
      });
      // Text typed but not saved yet stays when coming back to this page.
      const at = `club:report:${semester}`;
      const before = readSessionState<Data | null>(at);
      const was = before && written(before);
      const typed =
        !!was &&
        (JSON.stringify(readSessionState(`${at}:draft`)) !==
          JSON.stringify(was.fields) ||
          readSessionState(`${at}:photos`) !== was.photos);
      setData(d);
      if (typed) return;
      setDraft(written(d).fields);
      setPhotos(written(d).photos);
    } catch (e) {
      setMsg({
        ok: false,
        text: e instanceof Error ? e.message : "Could not load",
      });
    }
  }, [semester, setData, setDraft, setPhotos]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const locked =
    data?.review?.status === "submitted" || data?.review?.status === "approved";
  const save = async () => {
    setBusy("save");
    setMsg(null);
    try {
      await clubApi("/api/club/semester-review", {
        method: "PUT",
        body: JSON.stringify({
          semester,
          ...draft,
          photos: photos
            .split(/\s+/)
            .map((u) => u.trim())
            .filter(Boolean)
            .slice(0, 12)
            .map((url) => ({ url, caption: "" })),
        }),
      });
      setMsg({ ok: true, text: "Draft saved." });
      await load();
      return true;
    } catch (e) {
      setMsg({
        ok: false,
        text: e instanceof Error ? e.message : "Could not save",
      });
      return false;
    } finally {
      setBusy(null);
    }
  };
  const submit = async () => {
    const missing = REQUIRED.filter((k) => !draft[k]?.trim());
    if (missing.length) {
      setMsg({
        ok: false,
        text: `Fill in: ${missing.map((k) => FIELDS.find((f) => f.key === k)?.label).join(", ")}`,
      });
      return;
    }
    if (
      !confirm(
        "Submit the report? You can't edit it unless the college sends it back."
      )
    )
      return;
    if (!(await save())) return;
    setBusy("submit");
    try {
      await clubApi("/api/club/semester-review", {
        method: "POST",
        body: JSON.stringify({ semester }),
      });
      setMsg({ ok: true, text: "Submitted to the college." });
      await load();
    } catch (e) {
      setMsg({
        ok: false,
        text: e instanceof Error ? e.message : "Could not submit",
      });
    } finally {
      setBusy(null);
    }
  };

  const f = data?.facts;
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.02em]">
            Semester report
          </h1>
          <p className="mt-1 text-sm text-[var(--og-muted)]">
            Your club&apos;s report to the college for the semester.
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

      {!data ? (
        <p className="flex items-center gap-2 text-sm text-[var(--og-muted)]">
          <Loader2 className="size-4 animate-spin" aria-hidden /> Loading…
        </p>
      ) : !data.available ? (
        <p className="og-note">
          Semester reports are not set up yet. Ask the college admin.
        </p>
      ) : (
        <>
          <p className="text-sm">
            Status:{" "}
            <strong>
              {REVIEW_STATUS_LABEL[data.review?.status ?? "not_started"]}
            </strong>
            {data.review?.submitted_at &&
              ` · submitted ${shortDate(data.review.submitted_at)}`}
          </p>
          {data.review?.remarks && (
            <p className="og-note">College remarks: {data.review.remarks}</p>
          )}

          {f && (
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-[var(--og-line)] bg-[var(--og-line)] sm:grid-cols-3">
              {[
                ["Events held", f.events],
                ["Participants", f.registrations],
                ["Checked in", f.attended],
                ["Members", f.members],
                ["Certificates", f.certificates],
                [
                  "Budget used",
                  f.budget_allocated
                    ? `${inr(f.budget_spent)} of ${inr(f.budget_allocated)}`
                    : "—",
                ],
              ].map(([k, v]) => (
                <div key={k} className="bg-[var(--og-paper)] px-4 py-3">
                  <dt className="text-xs text-[var(--og-paper-muted)]">{k}</dt>
                  <dd className="mt-1 text-lg font-semibold tabular-nums">
                    {v}
                  </dd>
                </div>
              ))}
            </dl>
          )}
          <p className="-mt-3 text-xs text-[var(--og-muted)]">
            These numbers come from EMS and are saved with the report when you
            submit.
          </p>

          <div className="og-paper grid gap-4 rounded-xl p-5">
            {FIELDS.map((x) => (
              <label key={x.key}>
                <span className="og-label">
                  {x.label}
                  {REQUIRED.includes(x.key as (typeof REQUIRED)[number])
                    ? " *"
                    : ""}
                </span>
                <textarea
                  rows={4}
                  disabled={locked}
                  maxLength={4000}
                  value={draft[x.key] ?? ""}
                  onChange={(e) =>
                    setDraft({ ...draft, [x.key]: e.target.value })
                  }
                  className="og-input h-auto py-2"
                />
                <span className="mt-1 block text-xs text-[var(--og-paper-muted)]">
                  {x.hint}
                </span>
              </label>
            ))}
            <label>
              <span className="og-label">
                Event photo links (https, one per line, up to 12)
              </span>
              <textarea
                rows={3}
                disabled={locked}
                value={photos}
                onChange={(e) => setPhotos(e.target.value)}
                className="og-input h-auto py-2 font-mono text-xs"
              />
            </label>
          </div>
          {msg && (
            <p
              role={msg.ok ? "status" : "alert"}
              className={`text-sm ${msg.ok ? "text-emerald-400" : "text-red-400"}`}
            >
              {msg.text}
            </p>
          )}
          {!locked && (
            <div className="flex gap-2">
              <button
                type="button"
                className="og-ghost"
                onClick={save}
                disabled={!!busy}
              >
                {busy === "save" ? "Saving…" : "Save draft"}
              </button>
              <button
                type="button"
                className="og-btn"
                onClick={submit}
                disabled={!!busy}
              >
                {busy === "submit" ? "Submitting…" : "Submit to college"}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
