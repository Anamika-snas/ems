"use client";

import type React from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Download,
  FileSpreadsheet,
  Loader2,
  Send,
  Upload,
  Plus,
  Search,
  Trash2,
  Trophy,
  UserCheck,
  Users,
} from "lucide-react";
import logger from "@/lib/logger";
import type { EventLedger } from "./useEventLedger";
import type { Winner } from "@/types/api";
import type { Attendee } from "@/types/api";
import {
  downloadResultsTemplate,
  readResultsFile,
  type ParsedWorkbook,
} from "@/lib/excel/results-workbook";
import { parseRoll, rollProblem } from "@/lib/college/roll";
import { stackLabels } from "@/lib/stack-labels";

/** "CSE · 3rd yr" from a typed roll, an error for a typo, or nothing. */
function RollHint({ roll }: { roll: string }) {
  const v = roll.trim();
  if (!v) return null;
  const problem = rollProblem(v);
  if (problem) {
    return <span className="text-[11px] text-red-300">Check roll number</span>;
  }
  const info = parseRoll(v)!;
  const bits = [
    info.branch ?? `branch ${info.branchCode}`,
    info.yearOfStudy
      ? `year ${info.yearOfStudy}`
      : info.alumni
        ? "passed out"
        : null,
    info.otherCollege ? "other college" : null,
  ].filter(Boolean);
  return <span className="og-sub text-[11px]">{bits.join(" · ")}</span>;
}

/** "CSE · 3 · A" for a stored person. */
function studentLine(p: {
  branch?: string | null;
  year_of_study?: number | null;
  section?: string | null;
}) {
  const bits = [
    p.branch,
    p.year_of_study ? `Yr ${p.year_of_study}` : null,
    p.section,
  ];
  return bits.filter(Boolean).join(" · ") || "—";
}

async function call(url: string, init?: RequestInit) {
  const res = await fetch(url, {
    cache: "no-store",
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error || "Request failed");
  return body?.data;
}

function csvCell(v: string | number | null | undefined) {
  const s = String(v ?? "");
  // Quote, and defuse spreadsheet formulas (=, +, -, @).
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

function download(name: string, rows: (string | number | null)[][]) {
  const csv = rows.map((r) => r.map(csvCell).join(",")).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

const safeFile = (s: string) =>
  s
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase() || "event";

/**
 * After the event: declare winners (with roll numbers) and record who
 * actually attended. Winners' names show on the public event page once
 * the admin publishes the results; roll numbers and the attendance list
 * stay with the club and the admin.
 */
export function ResultsSection({
  eventId,
  eventName,
  ledger,
}: {
  eventId: string;
  eventName: string;
  ledger: EventLedger;
}) {
  // Bumped after an Excel upload so both panels reload what was saved.
  const [version, setVersion] = useState(0);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <ExcelPanel
        eventId={eventId}
        eventName={eventName}
        ledger={ledger}
        onSent={() => setVersion((v) => v + 1)}
      />
      <WinnersPanel
        key={`w${version}`}
        eventId={eventId}
        eventName={eventName}
      />
      <AttendancePanel
        key={`a${version}`}
        eventId={eventId}
        eventName={eventName}
        ledger={ledger}
      />
    </div>
  );
}

// ── Excel template: download, fill, upload, send ───────────────────────────

function ExcelPanel({
  eventId,
  eventName,
  ledger,
  onSent,
}: {
  eventId: string;
  eventName: string;
  ledger: EventLedger;
  onSent: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [parsed, setParsed] = useState<ParsedWorkbook | null>(null);
  const [busy, setBusy] = useState<"template" | "read" | "send" | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [inputKey, setInputKey] = useState(0);

  const template = async () => {
    setBusy("template");
    try {
      await downloadResultsTemplate(
        eventName,
        ledger.registrations
          .filter(
            (r) =>
              r.pass_type !== "waitlist" && r.registration_status === "approved"
          )
          .map((r) => ({ name: r.name, email: r.email }))
      );
    } catch (e) {
      logger.error("[results] template failed:", e);
      setNote({ ok: false, text: "Could not make the template. Try again." });
    } finally {
      setBusy(null);
    }
  };

  const pick = async (f: File | undefined) => {
    setNote(null);
    setParsed(null);
    setFile(f ?? null);
    if (!f) return;
    if (!/\.xlsx$/i.test(f.name)) {
      setNote({
        ok: false,
        text: "Upload the .xlsx file (Excel). Old .xls and .csv files are not supported.",
      });
      return;
    }
    if (f.size > 5 * 1024 * 1024) {
      setNote({
        ok: false,
        text: "That file is over 5 MB. Remove extra sheets or images and try again.",
      });
      return;
    }
    setBusy("read");
    try {
      setParsed(await readResultsFile(f));
    } catch (e) {
      logger.error("[results] read failed:", e);
      setNote({
        ok: false,
        text: "Could not read that file. Save it as .xlsx from Excel or Google Sheets and try again.",
      });
    } finally {
      setBusy(null);
    }
  };

  const send = async () => {
    if (!parsed) return;
    const parts = [`${parsed.attendees.length} attendees`];
    if (parsed.hasWinnersSheet) parts.push(`${parsed.winners.length} winners`);
    if (
      !window.confirm(
        `Send ${parts.join(" and ")} to the admin? This replaces the lists saved for this event.`
      )
    )
      return;
    setBusy("send");
    setNote(null);
    try {
      const a = await call(`/api/events/${eventId}/attendance`, {
        method: "PUT",
        body: JSON.stringify({ attendees: parsed.attendees }),
      });
      if (parsed.hasWinnersSheet) {
        await call(`/api/events/${eventId}/winners`, {
          method: "PUT",
          body: JSON.stringify({ winners: parsed.winners }),
        });
      }
      setNote({
        ok: true,
        text:
          `Sent to the admin: ${a.saved} attendees` +
          (parsed.hasWinnersSheet
            ? ` and ${parsed.winners.length} winners`
            : "") +
          "." +
          (a.skipped ? ` ${a.skipped} duplicate rows were skipped.` : ""),
      });
      setParsed(null);
      setFile(null);
      setInputKey((k) => k + 1);
      onSent();
    } catch (err) {
      setNote({
        ok: false,
        text: err instanceof Error ? err.message : "Could not send.",
      });
    } finally {
      setBusy(null);
    }
  };

  const blocked = !!parsed && parsed.errors.length > 0;

  return (
    <section className="og-glass og-rise p-3 sm:p-5" aria-labelledby="og-excel">
      <h2 id="og-excel" className="og-h2 inline-flex items-center gap-2 px-1">
        <FileSpreadsheet className="size-4" aria-hidden /> Excel sheet
      </h2>
      <ol className="og-sub mt-2 list-decimal space-y-0.5 pl-6">
        <li>
          Download the template. Confirmed registrations are already listed.
        </li>
        <li>
          Add roll numbers, delete people who didn&apos;t come, add walk-ins and
          winners.
        </li>
        <li>Upload the filled file and send it to the admin.</li>
      </ol>
      <div className="mt-4 flex flex-wrap items-center gap-2 px-1">
        <button
          type="button"
          className="og-ghost h-[34px] text-sm"
          onClick={template}
          disabled={busy !== null}
        >
          {busy === "template" ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <Download className="size-4" aria-hidden />
          )}
          Download template
        </button>
        <label className="og-ghost h-[34px] cursor-pointer text-sm focus-within:ring-2">
          {busy === "read" ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <Upload className="size-4" aria-hidden />
          )}
          {file ? "Choose another file" : "Upload filled sheet"}
          <input
            key={inputKey}
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="sr-only"
            disabled={busy !== null}
            onChange={(e) => pick(e.target.files?.[0])}
          />
        </label>
        {file && <span className="og-sub truncate">{file.name}</span>}
      </div>

      {parsed && (
        <div className="mt-4 px-1">
          <p className="text-sm">
            Found <strong>{parsed.attendees.length}</strong> attendees
            {parsed.hasWinnersSheet ? (
              <>
                {" "}
                and <strong>{parsed.winners.length}</strong> winners
              </>
            ) : (
              " (no Winners sheet, winners stay as they are)"
            )}
            .
          </p>
          {parsed.errors.length > 0 && (
            <div role="alert" className="og-note og-note--err mt-3 block">
              <p className="font-medium">
                Fix{" "}
                {parsed.errors.length === 1
                  ? "this"
                  : `these ${parsed.errors.length}`}{" "}
                in the sheet and upload again:
              </p>
              <ul className="mt-1 list-disc pl-5 text-xs">
                {parsed.errors.slice(0, 12).map((e) => (
                  <li key={e}>{e}</li>
                ))}
                {parsed.errors.length > 12 && (
                  <li>…and {parsed.errors.length - 12} more</li>
                )}
              </ul>
            </div>
          )}
          {!blocked && parsed.attendees.length > 0 && (
            <div className="og-paper mt-3 max-h-56 overflow-auto">
              <table
                className="og-table tbl-stack"
                style={stackLabels([
                  "Name",
                  "Roll no",
                  "Branch · Year · Sec",
                  "Email",
                ])}
              >
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col">Roll no</th>
                    <th scope="col">Branch · Year · Sec</th>
                    <th scope="col">Email</th>
                  </tr>
                </thead>
                <tbody>
                  {parsed.attendees.slice(0, 50).map((a, i) => (
                    <tr key={i}>
                      <td>{a.name}</td>
                      <td className="font-mono text-xs">{a.roll_no ?? "—"}</td>
                      <td className="whitespace-nowrap text-xs">
                        {studentLine({
                          ...a,
                          // Shown as the server will store it.
                          branch:
                            a.branch ??
                            (a.roll_no ? parseRoll(a.roll_no)?.branch : null),
                          year_of_study:
                            a.year_of_study ??
                            (a.roll_no
                              ? parseRoll(a.roll_no)?.yearOfStudy
                              : null),
                        })}
                      </td>
                      <td className="text-[var(--og-paper-muted)]">
                        {a.email ?? "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {parsed.attendees.length > 50 && (
                <p className="og-sub p-2">
                  …and {parsed.attendees.length - 50} more
                </p>
              )}
            </div>
          )}
          <button
            type="button"
            className="og-btn og-btn--sm mt-3"
            onClick={send}
            disabled={blocked || busy !== null}
          >
            {busy === "send" ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
            ) : (
              <Send className="size-3.5" aria-hidden />
            )}
            Send to admin
          </button>
        </div>
      )}

      {note && (
        <p
          role={note.ok ? "status" : "alert"}
          className={`og-note mt-3 ${note.ok ? "og-note--ok" : "og-note--err"}`}
        >
          {note.text}
        </p>
      )}
    </section>
  );
}

// ── Winners ────────────────────────────────────────────────────────────────

type Row = {
  key: string;
  position: number;
  prize: string;
  name: string;
  roll_no: string;
  section: string;
  team_name: string;
};

const PLACE = ["1st", "2nd", "3rd"];
const placeLabel = (p: number) => PLACE[p - 1] ?? `${p}th`;
let rowSeq = 0;
const newRow = (position: number): Row => ({
  key: `r${++rowSeq}`,
  position,
  prize: "",
  name: "",
  roll_no: "",
  section: "",
  team_name: "",
});

function WinnersPanel({
  eventId,
  eventName,
}: {
  eventId: string;
  eventName: string;
}) {
  const [rows, setRows] = useState<Row[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading"
  );
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await call(`/api/events/${eventId}/winners`);
      const list = (data.winners as Winner[]).map((w) => ({
        key: w.id,
        position: w.position,
        prize: w.prize ?? "",
        name: w.name,
        roll_no: w.roll_no ?? "",
        section: w.section ?? "",
        team_name: w.team_name ?? "",
      }));
      setRows(list.length ? list : [newRow(1), newRow(2), newRow(3)]);
      setDirty(false);
      setStatus("ready");
    } catch (e) {
      logger.error("[results] winners load failed:", e);
      setStatus("error");
    }
  }, [eventId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const update = (key: string, patch: Partial<Row>) => {
    setRows((prev) =>
      prev.map((r) => (r.key === key ? { ...r, ...patch } : r))
    );
    setDirty(true);
    setNote(null);
  };

  const filled = rows.filter((r) => r.name.trim());

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const bad = filled.find((r) => r.roll_no.trim() && rollProblem(r.roll_no));
    if (bad) {
      setNote({ ok: false, text: rollProblem(bad.roll_no)! });
      return;
    }
    setSaving(true);
    setNote(null);
    try {
      await call(`/api/events/${eventId}/winners`, {
        method: "PUT",
        body: JSON.stringify({
          winners: filled.map((r) => ({
            position: r.position,
            prize: r.prize.trim() || null,
            name: r.name.trim(),
            roll_no: r.roll_no.trim() || null,
            section: r.section.trim() || null,
            team_name: r.team_name.trim() || null,
          })),
        }),
      });
      setNote({
        ok: true,
        text: filled.length
          ? `Saved ${filled.length} winner${filled.length === 1 ? "" : "s"}. Sent to the admin. Names show on the public event page once the admin publishes the results.`
          : "Winners cleared.",
      });
      setDirty(false);
    } catch (err) {
      setNote({
        ok: false,
        text: err instanceof Error ? err.message : "Could not save.",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      className="og-glass og-rise p-3 sm:p-5"
      aria-labelledby="og-winners"
    >
      <div className="mb-3 flex flex-wrap items-center gap-3 px-1">
        <h2
          id="og-winners"
          className="og-h2 mr-auto inline-flex items-center gap-2"
        >
          <Trophy className="size-4" aria-hidden /> Winners
        </h2>
        {filled.length > 0 && (
          <button
            type="button"
            className="og-ghost h-[30px] text-xs"
            onClick={() =>
              download(`${safeFile(eventName)}-winners.csv`, [
                [
                  "Place",
                  "Prize",
                  "Name",
                  "Roll no",
                  "Branch",
                  "Year",
                  "Section",
                  "Team",
                ],
                ...filled.map((r) => {
                  const info = r.roll_no ? parseRoll(r.roll_no) : null;
                  return [
                    placeLabel(r.position),
                    r.prize,
                    r.name,
                    r.roll_no,
                    info?.branch ?? "",
                    info?.yearOfStudy ?? "",
                    r.section,
                    r.team_name,
                  ];
                }),
              ])
            }
          >
            <Download className="size-3.5" aria-hidden /> CSV
          </button>
        )}
      </div>
      <p className="og-sub mb-4 px-1">
        One row per person. For a team, add a row for each member with the same
        place and team name. Leave a row&apos;s name empty to skip it.
      </p>

      {status === "loading" && (
        <p className="og-sub flex items-center gap-2 px-1">
          <Loader2 className="size-4 animate-spin" aria-hidden /> Loading…
        </p>
      )}
      {status === "error" && (
        <p role="alert" className="og-note og-note--err">
          Could not load winners.
          <button type="button" onClick={load} className="ml-auto underline">
            Retry
          </button>
        </p>
      )}

      {status === "ready" && (
        <form onSubmit={save} aria-busy={saving}>
          <div className="relative og-paper overflow-x-auto">
            <table
              className="og-table tbl-stack tbl-act tbl-act-top"
              style={stackLabels([
                "Place",
                "Prize / title",
                "Name",
                "Roll no",
                "Sec",
                "Team",
                "",
              ])}
            >
              <thead>
                <tr>
                  <th scope="col" className="w-24">
                    Place
                  </th>
                  <th scope="col">Prize / title</th>
                  <th scope="col">Name</th>
                  <th scope="col">Roll no</th>
                  <th scope="col" className="w-16">
                    Sec
                  </th>
                  <th scope="col">Team</th>
                  <th scope="col" className="w-10">
                    <span className="sr-only">Remove</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.key}>
                    <td>
                      <select
                        aria-label={`Place for row ${i + 1}`}
                        value={r.position}
                        onChange={(e) =>
                          update(r.key, { position: Number(e.target.value) })
                        }
                        className="og-input !h-8 !py-0"
                      >
                        {Array.from({ length: 10 }, (_, n) => n + 1).map(
                          (p) => (
                            <option key={p} value={p}>
                              {placeLabel(p)}
                            </option>
                          )
                        )}
                      </select>
                    </td>
                    <td>
                      <input
                        aria-label={`Prize for row ${i + 1}`}
                        placeholder="e.g. Winner, Best design"
                        maxLength={80}
                        value={r.prize}
                        onChange={(e) =>
                          update(r.key, { prize: e.target.value })
                        }
                        className="og-input !h-8"
                      />
                    </td>
                    <td>
                      <input
                        aria-label={`Name for row ${i + 1}`}
                        maxLength={120}
                        value={r.name}
                        onChange={(e) =>
                          update(r.key, { name: e.target.value })
                        }
                        className="og-input !h-8"
                      />
                    </td>
                    <td>
                      <input
                        aria-label={`Roll number for row ${i + 1}`}
                        placeholder="e.g. 24R21A0501"
                        maxLength={40}
                        value={r.roll_no}
                        onChange={(e) =>
                          update(r.key, {
                            roll_no: e.target.value.toUpperCase(),
                          })
                        }
                        className="og-input !h-8 uppercase"
                      />
                      <RollHint roll={r.roll_no} />
                    </td>
                    <td>
                      <input
                        aria-label={`Section for row ${i + 1}`}
                        placeholder="A"
                        maxLength={10}
                        value={r.section}
                        onChange={(e) =>
                          update(r.key, {
                            section: e.target.value.toUpperCase(),
                          })
                        }
                        className="og-input !h-8 w-14 uppercase"
                      />
                    </td>
                    <td>
                      <input
                        aria-label={`Team for row ${i + 1}`}
                        maxLength={120}
                        value={r.team_name}
                        onChange={(e) =>
                          update(r.key, { team_name: e.target.value })
                        }
                        className="og-input !h-8"
                      />
                    </td>
                    <td>
                      <button
                        type="button"
                        className="og-icon-btn"
                        aria-label={`Remove row ${i + 1}`}
                        onClick={() => {
                          setRows((prev) =>
                            prev.filter((x) => x.key !== r.key)
                          );
                          setDirty(true);
                        }}
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2 px-1">
            <button
              type="button"
              className="og-ghost h-[34px] text-sm"
              onClick={() => {
                const last = rows[rows.length - 1]?.position ?? 0;
                setRows((prev) => [...prev, newRow(Math.min(last + 1, 10))]);
              }}
            >
              <Plus className="size-4" aria-hidden /> Add row
            </button>
            <button
              type="submit"
              className="og-btn og-btn--sm ml-auto"
              disabled={saving || !dirty}
            >
              {saving && (
                <Loader2 className="size-3.5 animate-spin" aria-hidden />
              )}
              {saving ? "Saving…" : "Save winners"}
            </button>
          </div>
          {note && (
            <p
              role={note.ok ? "status" : "alert"}
              className={`og-note mt-3 ${note.ok ? "og-note--ok" : "og-note--err"}`}
            >
              {note.text}
            </p>
          )}
        </form>
      )}
    </section>
  );
}

// ── Attendance ─────────────────────────────────────────────────────────────

/** "Name, Roll no" or "Roll no, Name" per line; tabs work too (Excel paste). */
export function parseAttendeeLines(text: string) {
  const rollLike = (s: string) => /\d/.test(s) && !/\s/.test(s);
  return text
    .split(/\r?\n/)
    .map((line) =>
      line
        .split(/\t|,/)
        .map((p) => p.trim())
        .filter(Boolean)
    )
    .filter((parts) => parts.length > 0)
    .map((parts) => {
      const [a, b = ""] = parts;
      // Put the part that looks like a roll number (has digits, no spaces)
      // in roll_no, whichever column it came in.
      const [name, roll] = rollLike(a) && !rollLike(b) && b ? [b, a] : [a, b];
      return { name, roll_no: roll ? roll.toUpperCase() : null };
    })
    .filter((r) => r.name && !/^name$/i.test(r.name));
}

function AttendancePanel({
  eventId,
  eventName,
  ledger,
}: {
  eventId: string;
  eventName: string;
  ledger: EventLedger;
}) {
  const [list, setList] = useState<Attendee[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading"
  );
  const [query, setQuery] = useState("");
  const [name, setName] = useState("");
  const [roll, setRoll] = useState("");
  const [section, setSection] = useState("");
  const [paste, setPaste] = useState("");
  const [showPaste, setShowPaste] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await call(`/api/events/${eventId}/attendance`);
      setList(data.attendees);
      setStatus("ready");
    } catch (e) {
      logger.error("[results] attendance load failed:", e);
      setStatus("error");
    }
  }, [eventId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const add = async (
    attendees: {
      name: string;
      roll_no?: string | null;
      email?: string | null;
      participant_id?: string | null;
      section?: string | null;
    }[]
  ) => {
    if (!attendees.length) return false;
    const bad = attendees.find((a) => a.roll_no && rollProblem(a.roll_no));
    if (bad) {
      setNote({ ok: false, text: `${bad.name}: ${rollProblem(bad.roll_no!)}` });
      return false;
    }
    setBusy(true);
    setNote(null);
    try {
      const r = await call(`/api/events/${eventId}/attendance`, {
        method: "POST",
        body: JSON.stringify({ attendees }),
      });
      setNote({
        ok: true,
        text:
          `Added ${r.added}.` +
          (r.skipped ? ` Skipped ${r.skipped} already on the list.` : ""),
      });
      await load();
      return true;
    } catch (err) {
      setNote({
        ok: false,
        text: err instanceof Error ? err.message : "Could not add.",
      });
      return false;
    } finally {
      setBusy(false);
    }
  };

  // Confirmed registrations not yet marked present.
  const present = useMemo(
    () => new Set(list.map((a) => a.participant_id).filter(Boolean)),
    [list]
  );
  const unmarked = ledger.registrations.filter(
    (r) =>
      r.pass_type !== "waitlist" &&
      r.registration_status === "approved" &&
      !present.has(r.id)
  );

  const remove = async (a: Attendee) => {
    setBusy(true);
    setNote(null);
    try {
      await call(
        `/api/events/${eventId}/attendance?attendeeId=${encodeURIComponent(a.id)}`,
        { method: "DELETE" }
      );
      setList((prev) => prev.filter((x) => x.id !== a.id));
    } catch (err) {
      setNote({
        ok: false,
        text: err instanceof Error ? err.message : "Could not remove.",
      });
    } finally {
      setBusy(false);
    }
  };

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        (a.roll_no ?? "").toLowerCase().includes(q) ||
        (a.branch ?? "").toLowerCase().includes(q) ||
        (a.email ?? "").toLowerCase().includes(q)
    );
  }, [list, query]);

  const parsed = useMemo(() => parseAttendeeLines(paste), [paste]);

  return (
    <section
      className="og-glass og-rise p-3 sm:p-5"
      aria-labelledby="og-attend"
    >
      <div className="mb-3 flex flex-wrap items-center gap-3 px-1">
        <h2
          id="og-attend"
          className="og-h2 mr-auto inline-flex items-center gap-2"
        >
          <UserCheck className="size-4" aria-hidden /> Attendance
          <span className="og-sub">· {list.length} present</span>
        </h2>
        {unmarked.length > 0 && (
          <button
            type="button"
            className="og-ghost h-[30px] text-xs"
            disabled={busy}
            onClick={() => {
              if (
                !window.confirm(
                  `Mark all ${unmarked.length} confirmed registrations as attended? You can remove anyone who didn't come.`
                )
              )
                return;
              void add(
                unmarked.map((r) => ({
                  name: r.name,
                  email: r.email,
                  participant_id: r.id,
                }))
              );
            }}
          >
            <Users className="size-3.5" aria-hidden /> Mark {unmarked.length}{" "}
            registered as present
          </button>
        )}
        {list.length > 0 && (
          <button
            type="button"
            className="og-ghost h-[30px] text-xs"
            onClick={() =>
              download(`${safeFile(eventName)}-attendance.csv`, [
                [
                  "Name",
                  "Roll no",
                  "Email",
                  "Branch",
                  "Year",
                  "Section",
                  "Registered",
                ],
                ...list.map((a) => [
                  a.name,
                  a.roll_no,
                  a.email,
                  a.branch,
                  a.year_of_study,
                  a.section,
                  a.participant_id ? "yes" : "walk-in",
                ]),
              ])
            }
          >
            <Download className="size-3.5" aria-hidden /> CSV
          </button>
        )}
      </div>

      {/* Add one person */}
      <form
        className="mb-3 flex flex-wrap items-end gap-2 px-1 max-sm:grid max-sm:grid-cols-[minmax(0,1fr)_5rem]"
        onSubmit={async (e) => {
          e.preventDefault();
          const ok = await add([
            {
              name: name.trim(),
              roll_no: roll.trim() || null,
              section: section.trim() || null,
            },
          ]);
          if (ok) {
            setName("");
            setRoll("");
            setSection("");
          }
        }}
      >
        <label className="grid gap-1 max-sm:col-span-2">
          <span className="og-label">Name</span>
          <input
            required
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="og-input !h-9 w-56 max-sm:w-full"
          />
        </label>
        <label className="grid gap-1">
          <span className="og-label">Roll no</span>
          <input
            maxLength={40}
            value={roll}
            onChange={(e) => setRoll(e.target.value.toUpperCase())}
            placeholder="24R21A0501"
            className="og-input !h-9 w-40 uppercase max-sm:w-full"
          />
          <RollHint roll={roll} />
        </label>
        <label className="grid gap-1">
          <span className="og-label">Section</span>
          <input
            maxLength={10}
            value={section}
            onChange={(e) => setSection(e.target.value.toUpperCase())}
            placeholder="A"
            className="og-input !h-9 w-16 uppercase max-sm:w-full"
          />
        </label>
        <button
          type="submit"
          className="og-btn og-btn--sm max-sm:col-span-2"
          disabled={busy}
        >
          <Plus className="size-3.5" aria-hidden /> Add
        </button>
        <button
          type="button"
          className="og-ghost h-[34px] text-sm max-sm:col-span-2"
          aria-expanded={showPaste}
          onClick={() => setShowPaste((v) => !v)}
        >
          Paste a list
        </button>
      </form>

      {showPaste && (
        <div className="mb-4 px-1">
          <label className="grid gap-1">
            <span className="og-label">
              One person per line: Name, Roll no (you can paste from Excel)
            </span>
            <textarea
              rows={6}
              value={paste}
              onChange={(e) => setPaste(e.target.value)}
              placeholder={"Asha Rao, 24R21A0501\nVikram S, 24R21A0502"}
              className="og-input !min-h-[140px] font-mono text-xs"
            />
          </label>
          <div className="mt-2 flex items-center gap-2">
            <span className="og-sub">{parsed.length} people found</span>
            <button
              type="button"
              className="og-btn og-btn--sm ml-auto"
              disabled={busy || parsed.length === 0}
              onClick={async () => {
                if (await add(parsed)) {
                  setPaste("");
                  setShowPaste(false);
                }
              }}
            >
              Add {parsed.length || ""} to attendance
            </button>
          </div>
        </div>
      )}

      {note && (
        <p
          role={note.ok ? "status" : "alert"}
          className={`og-note mb-3 ${note.ok ? "og-note--ok" : "og-note--err"}`}
        >
          {note.text}
        </p>
      )}

      {status === "loading" && (
        <p className="og-sub flex items-center gap-2 px-1">
          <Loader2 className="size-4 animate-spin" aria-hidden /> Loading…
        </p>
      )}
      {status === "error" && (
        <p role="alert" className="og-note og-note--err">
          Could not load attendance.
          <button type="button" onClick={load} className="ml-auto underline">
            Retry
          </button>
        </p>
      )}
      {status === "ready" && (
        <>
          {list.length > 8 && (
            <label className="og-search mb-3 w-full sm:w-56">
              <span className="sr-only">Search attendance</span>
              <input
                type="search"
                placeholder="Search name or roll no"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <Search className="size-3.5" aria-hidden />
            </label>
          )}
          <div className="og-paper max-h-[60dvh] overflow-auto">
            <table
              className="og-table tbl-stack tbl-act tbl-act-top"
              style={stackLabels([
                "Name",
                "Roll no",
                "Branch · Year · Sec",
                "Email",
                "Source",
                "",
              ])}
            >
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Roll no</th>
                  <th scope="col">Branch · Year · Sec</th>
                  <th scope="col">Email</th>
                  <th scope="col">Source</th>
                  <th scope="col" className="w-10">
                    <span className="sr-only">Remove</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center og-sub">
                      {list.length
                        ? "No one matches."
                        : "No one marked present yet."}
                    </td>
                  </tr>
                )}
                {shown.map((a) => (
                  <tr key={a.id}>
                    <td className="max-w-[200px] truncate font-medium">
                      {a.name}
                    </td>
                    <td className="whitespace-nowrap font-mono text-xs">
                      {a.roll_no ?? "—"}
                    </td>
                    <td className="whitespace-nowrap text-xs">
                      {studentLine(a)}
                    </td>
                    <td className="max-w-[220px] truncate text-[var(--og-paper-muted)]">
                      {a.email ?? "—"}
                    </td>
                    <td className="whitespace-nowrap text-xs">
                      {a.participant_id ? "Registered" : "Walk-in"}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="og-icon-btn"
                        aria-label={`Remove ${a.name}`}
                        disabled={busy}
                        onClick={() => remove(a)}
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
