"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  Trash2,
  XCircle,
} from "lucide-react";
import { clubApi } from "@/components/club/clubApi";
import {
  SESSION_CATEGORIES,
  SESSION_LIMITS,
  formatDay,
  fromIst,
  istDate,
  istTime,
  scheduleIssues,
  sessionCategoryLabel,
  type ScheduleIssue,
  type Session,
  type SessionCategory,
} from "@/lib/events/schedule";

/** A session while editing: date and times as typed (college time). */
type Row = Omit<Session, "starts_at" | "ends_at"> & {
  date: string;
  start: string;
  end: string;
};

const toRow = (s: Session): Row => ({
  ...s,
  date: istDate(s.starts_at),
  start: istTime(s.starts_at),
  end: istTime(s.ends_at),
});
const toSession = ({ date, start, end, ...s }: Row): Session => ({
  ...s,
  starts_at: date && start ? fromIst(date, start) : "",
  ends_at: date && end ? fromIst(date, end) : "",
});
const valid = (r: Row) => !!(r.date && r.start && r.end);

type Loaded = {
  available: boolean;
  event: { start_datetime: string | null; end_datetime: string | null } | null;
  published_at: string | null;
  sessions: Session[];
};

/**
 * Event schedule builder: sessions across days with venue, speaker and
 * category. Conflicts show as you type; the server checks again on save.
 */
export function ScheduleSection({ eventId }: { eventId: string }) {
  const [data, setData] = useState<Loaded | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [saved, setSaved] = useState<string>("[]");
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(() => {
    clubApi<Loaded>(`/api/events/${eventId}/sessions`)
      .then((d) => {
        setData(d);
        const r = d.sessions.map(toRow);
        setRows(r);
        setSaved(JSON.stringify(r));
      })
      .catch((e: Error) => setNote({ ok: false, text: e.message }));
  }, [eventId]);

  useEffect(load, [load]);

  const dirty = JSON.stringify(rows) !== saved;
  const event = data?.event ?? null;
  const firstDay = event?.start_datetime ? istDate(event.start_datetime) : "";
  const lastDay = event?.end_datetime ? istDate(event.end_datetime) : firstDay;

  const issues: ScheduleIssue[] = useMemo(
    () =>
      event ? scheduleIssues(rows.filter(valid).map(toSession), event) : [],
    [rows, event]
  );
  const incomplete = rows.filter((r) => !valid(r) || !r.title.trim());
  const errorsFor = (id: string) => issues.filter((i) => i.ids.includes(id));
  const blocking =
    issues.some((i) => i.level === "error") || incomplete.length > 0;

  // Days in the event, plus any day a session is on (so nothing hides).
  const days = useMemo(() => {
    const set = new Set<string>();
    if (firstDay) {
      for (
        let d = new Date(`${firstDay}T12:00:00+05:30`);
        istDate(d) <= lastDay && set.size < 31;
        d = new Date(d.getTime() + 86400000)
      )
        set.add(istDate(d));
    }
    for (const r of rows) if (r.date) set.add(r.date);
    return [...set].sort();
  }, [firstDay, lastDay, rows]);

  const update = (id: string, patch: Partial<Row>) =>
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  const add = (date: string, from?: Row) => {
    const sameDay = rows.filter((r) => r.date === date);
    const lastEnd = sameDay
      .map((r) => r.end)
      .filter(Boolean)
      .sort()
      .pop();
    const start = from
      ? from.start
      : lastEnd ||
        (date === firstDay && event?.start_datetime
          ? istTime(event.start_datetime)
          : "10:00");
    const [h, m] = start.split(":").map(Number);
    const endH = Math.min(h + 1, 23);
    const row: Row = {
      id: crypto.randomUUID(),
      title: from ? `${from.title} (copy)` : "",
      description: from?.description ?? "",
      venue: from?.venue ?? sameDay[sameDay.length - 1]?.venue ?? "",
      speaker: from?.speaker ?? "",
      category: from?.category ?? "session",
      banner_url: from?.banner_url ?? "",
      instructions: from?.instructions ?? "",
      position: rows.length ? Math.max(...rows.map((r) => r.position)) + 1 : 0,
      date,
      start,
      end: from
        ? from.end
        : `${String(endH).padStart(2, "0")}:${String(m).padStart(2, "0")}`,
    };
    setRows((rs) => [...rs, row]);
    setOpen(row.id);
  };

  /** Up/down inside one day; positions are rewritten in display order. */
  const move = (id: string, d: -1 | 1) => {
    setRows((rs) => {
      const list = ordered(rs);
      const i = list.findIndex((r) => r.id === id);
      const j = i + d;
      if (j < 0 || j >= list.length || list[j].date !== list[i].date) return rs;
      [list[i], list[j]] = [list[j], list[i]];
      return list.map((r, k) => ({ ...r, position: k }));
    });
  };
  const sortByTime = () =>
    setRows((rs) =>
      [...rs]
        .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))
        .map((r, k) => ({ ...r, position: k }))
    );

  const save = async () => {
    setBusy("save");
    setNote(null);
    try {
      const d = await clubApi<{ sessions: Session[]; issues: ScheduleIssue[] }>(
        `/api/events/${eventId}/sessions`,
        {
          method: "PUT",
          body: JSON.stringify({
            sessions: ordered(rows).map((r, k) => ({
              ...toSession(r),
              position: k,
            })),
          }),
        }
      );
      const r = d.sessions.map(toRow);
      setRows(r);
      setSaved(JSON.stringify(r));
      setNote({
        ok: true,
        text: data?.published_at
          ? "Saved. The event page shows the new schedule now."
          : "Saved as a draft. Publish it when it's ready.",
      });
    } catch (e) {
      setNote({
        ok: false,
        text: e instanceof Error ? e.message : "Could not save",
      });
    } finally {
      setBusy(null);
    }
  };

  const publish = async (published: boolean) => {
    setBusy("publish");
    setNote(null);
    try {
      const d = await clubApi<{ published_at: string | null }>(
        `/api/events/${eventId}/sessions`,
        { method: "PATCH", body: JSON.stringify({ published }) }
      );
      setData((x) => (x ? { ...x, published_at: d.published_at } : x));
      setNote({
        ok: true,
        text: published
          ? "Published on the event page."
          : "Hidden from the event page.",
      });
    } catch (e) {
      setNote({
        ok: false,
        text: e instanceof Error ? e.message : "Could not update",
      });
    } finally {
      setBusy(null);
    }
  };

  if (!data)
    return note ? (
      <p className="text-sm text-red-300">{note.text}</p>
    ) : (
      <div className="og-skel h-72" />
    );
  if (!data.available)
    return (
      <div className="og-note og-note--info max-w-2xl p-4 text-sm">
        Schedules need a one-time database update (the{" "}
        <code>event_sessions</code> table). Ask the admin to apply it.
      </div>
    );

  const list = ordered(rows);

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="og-h2">Schedule</h2>
          <p className="mt-1 text-sm text-[var(--og-muted)]">
            Sessions by day, in college time (IST).{" "}
            {data.published_at ? (
              <span className="text-emerald-300">
                Published on the event page.
              </span>
            ) : (
              <span>Draft: students can&apos;t see it yet.</span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {rows.length > 1 && (
            <button
              type="button"
              className="og-ghost h-9 px-3 text-sm"
              onClick={sortByTime}
            >
              Sort by time
            </button>
          )}
          {data.published_at ? (
            <button
              type="button"
              className="og-ghost h-9 px-3 text-sm"
              disabled={busy !== null}
              onClick={() => publish(false)}
            >
              <EyeOff className="size-4" aria-hidden />
              Unpublish
            </button>
          ) : (
            <button
              type="button"
              className="og-ghost h-9 px-3 text-sm"
              disabled={busy !== null || dirty || rows.length === 0}
              title={dirty ? "Save first" : undefined}
              onClick={() => publish(true)}
            >
              <Eye className="size-4" aria-hidden />
              Publish
            </button>
          )}
          <button
            type="button"
            className="og-btn h-9 px-4 text-sm"
            disabled={busy !== null || !dirty || blocking}
            onClick={save}
          >
            {busy === "save" && (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            )}
            Save schedule
          </button>
        </div>
      </div>

      {note && (
        <p
          className={`text-sm ${note.ok ? "text-emerald-300" : "text-red-300"}`}
        >
          {note.text}
        </p>
      )}

      {(issues.length > 0 || incomplete.length > 0) && (
        <ul className="flex flex-col gap-1.5 text-sm" aria-live="polite">
          {incomplete.length > 0 && (
            <li className="flex items-start gap-2 text-red-300">
              <XCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
              {incomplete.length} session
              {incomplete.length === 1 ? " needs" : "s need"} a title, date,
              start and end.
            </li>
          )}
          {issues.map((i, k) => (
            <li
              key={k}
              className={`flex items-start gap-2 ${i.level === "error" ? "text-red-300" : "text-amber-300"}`}
            >
              {i.level === "error" ? (
                <XCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
              ) : (
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
              )}
              <button
                type="button"
                className="text-left hover:underline"
                onClick={() => setOpen(i.ids[0])}
              >
                {i.message}
              </button>
            </li>
          ))}
        </ul>
      )}

      <datalist id="venue-suggestions">
        {[...new Set(rows.map((r) => r.venue.trim()).filter(Boolean))].map(
          (v) => (
            <option key={v} value={v} />
          )
        )}
      </datalist>

      {days.length === 0 && (
        <p className="text-sm text-[var(--og-muted)]">
          Set the event dates in Event info first.
        </p>
      )}

      {days.map((day, n) => {
        const items = list.filter((r) => r.date === day);
        const outside = firstDay && (day < firstDay || day > lastDay);
        return (
          <section
            key={day}
            aria-label={formatDay(day)}
            className="og-paper overflow-hidden rounded-xl"
          >
            <header className="flex items-baseline justify-between gap-3 border-b border-[var(--og-paper-line)] px-4 py-3">
              <h3 className="text-sm font-semibold">
                Day {n + 1}{" "}
                <span className="font-normal text-[var(--og-paper-muted)]">
                  · {formatDay(day)}
                </span>
              </h3>
              {outside && (
                <span className="text-xs text-red-300">
                  Outside the event dates
                </span>
              )}
            </header>
            <ul className="divide-y divide-[var(--og-paper-line)]">
              {items.map((r, i) => {
                const mine = errorsFor(r.id);
                const isOpen = open === r.id;
                const err =
                  mine.some((x) => x.level === "error") ||
                  !valid(r) ||
                  !r.title.trim();
                const warn = !err && mine.length > 0;
                return (
                  <li
                    key={r.id}
                    className={
                      err
                        ? "bg-red-500/[0.04]"
                        : warn
                          ? "bg-amber-500/[0.04]"
                          : ""
                    }
                  >
                    <div className="flex items-center gap-x-3 px-4 py-2.5 max-sm:flex-wrap">
                      <span className="w-[92px] shrink-0 font-mono text-xs tabular-nums text-[var(--og-paper-muted)] max-sm:order-2 max-sm:flex-1">
                        {r.start || "--:--"}–{r.end || "--:--"}
                      </span>
                      <button
                        type="button"
                        onClick={() => setOpen(isOpen ? null : r.id)}
                        aria-expanded={isOpen}
                        className="min-w-0 flex-1 text-left max-sm:min-h-11 max-sm:basis-[calc(100%-32px)]"
                      >
                        <span className="block text-sm font-medium sm:truncate">
                          {r.title || (
                            <span className="text-[var(--og-paper-muted)]">
                              Untitled session
                            </span>
                          )}
                        </span>
                        <span className="block truncate text-xs text-[var(--og-paper-muted)]">
                          {[
                            sessionCategoryLabel(r.category),
                            r.venue,
                            r.speaker,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </button>
                      {(err || warn) && (
                        <span
                          className={err ? "text-red-300" : "text-amber-300"}
                          title={mine.map((x) => x.message).join("\n")}
                        >
                          {err ? (
                            <XCircle
                              className="size-4"
                              aria-label="Has a problem"
                            />
                          ) : (
                            <AlertTriangle
                              className="size-4"
                              aria-label="Has a warning"
                            />
                          )}
                        </span>
                      )}
                      <span className="flex shrink-0 max-sm:order-3 max-sm:-mr-2">
                        <Icon
                          label="Move up"
                          disabled={i === 0}
                          onClick={() => move(r.id, -1)}
                        >
                          <ArrowUp className="size-4" />
                        </Icon>
                        <Icon
                          label="Move down"
                          disabled={i === items.length - 1}
                          onClick={() => move(r.id, 1)}
                        >
                          <ArrowDown className="size-4" />
                        </Icon>
                        <Icon label="Duplicate" onClick={() => add(r.date, r)}>
                          <Copy className="size-4" />
                        </Icon>
                        <Icon
                          label="Delete session"
                          danger
                          onClick={() => {
                            setRows((rs) => rs.filter((x) => x.id !== r.id));
                            if (isOpen) setOpen(null);
                          }}
                        >
                          <Trash2 className="size-4" />
                        </Icon>
                      </span>
                    </div>
                    {isOpen && (
                      <SessionForm
                        row={r}
                        days={days}
                        onChange={(p) => update(r.id, p)}
                      />
                    )}
                  </li>
                );
              })}
            </ul>
            <button
              type="button"
              onClick={() => add(day)}
              className="flex w-full items-center gap-2 border-t border-[var(--og-paper-line)] px-4 py-2.5 text-sm text-[var(--og-paper-muted)] hover:bg-white/[0.02] hover:text-[var(--og-paper-text)]"
            >
              <Plus className="size-4" aria-hidden />
              Add session to day {n + 1}
            </button>
          </section>
        );
      })}
    </div>
  );
}

/** Display order: by day, then the club's own order. */
function ordered(rows: Row[]) {
  return [...rows].sort(
    (a, b) => a.date.localeCompare(b.date) || a.position - b.position
  );
}

function SessionForm({
  row: r,
  days,
  onChange,
}: {
  row: Row;
  days: string[];
  onChange: (p: Partial<Row>) => void;
}) {
  const id = `s-${r.id.slice(0, 8)}`;
  return (
    <div className="grid gap-3 border-t border-[var(--og-paper-line)] bg-black/10 px-4 py-4 sm:grid-cols-6">
      <Field label="Title *" id={`${id}-t`} className="sm:col-span-4">
        <input
          id={`${id}-t`}
          value={r.title}
          maxLength={SESSION_LIMITS.title}
          onChange={(e) => onChange({ title: e.target.value })}
          className="og-input h-9"
          placeholder="e.g. Opening keynote"
        />
      </Field>
      <Field label="Type" id={`${id}-c`} className="sm:col-span-2">
        <select
          id={`${id}-c`}
          value={r.category}
          onChange={(e) =>
            onChange({ category: e.target.value as SessionCategory })
          }
          className="og-input h-9"
        >
          {SESSION_CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Day" id={`${id}-d`} className="sm:col-span-2">
        <select
          id={`${id}-d`}
          value={r.date}
          onChange={(e) => onChange({ date: e.target.value })}
          className="og-input h-9"
        >
          {days.map((d) => (
            <option key={d} value={d}>
              {formatDay(d)}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Starts" id={`${id}-s`} className="sm:col-span-2">
        <input
          id={`${id}-s`}
          type="time"
          value={r.start}
          onChange={(e) => onChange({ start: e.target.value })}
          className="og-input h-9"
        />
      </Field>
      <Field label="Ends" id={`${id}-e`} className="sm:col-span-2">
        <input
          id={`${id}-e`}
          type="time"
          value={r.end}
          onChange={(e) => onChange({ end: e.target.value })}
          className="og-input h-9"
        />
      </Field>
      <Field label="Venue" id={`${id}-v`} className="sm:col-span-3">
        <input
          id={`${id}-v`}
          value={r.venue}
          maxLength={SESSION_LIMITS.venue}
          onChange={(e) => onChange({ venue: e.target.value })}
          className="og-input h-9"
          placeholder="e.g. Seminar Hall A"
          list="venue-suggestions"
        />
      </Field>
      <Field
        label="Speaker or coordinator"
        id={`${id}-p`}
        className="sm:col-span-3"
      >
        <input
          id={`${id}-p`}
          value={r.speaker}
          maxLength={SESSION_LIMITS.speaker}
          onChange={(e) => onChange({ speaker: e.target.value })}
          className="og-input h-9"
          placeholder="Separate people with commas"
        />
      </Field>
      <Field label="Description" id={`${id}-x`} className="sm:col-span-6">
        <textarea
          id={`${id}-x`}
          rows={3}
          value={r.description}
          maxLength={SESSION_LIMITS.description}
          onChange={(e) => onChange({ description: e.target.value })}
          className="og-input"
        />
      </Field>
      <Field
        label="Instructions for participants"
        id={`${id}-i`}
        className="sm:col-span-4"
      >
        <input
          id={`${id}-i`}
          value={r.instructions}
          maxLength={SESSION_LIMITS.instructions}
          onChange={(e) => onChange({ instructions: e.target.value })}
          className="og-input h-9"
          placeholder="e.g. Bring a laptop with Python installed"
        />
      </Field>
      <Field
        label="Banner link (optional)"
        id={`${id}-b`}
        className="sm:col-span-2"
      >
        <input
          id={`${id}-b`}
          value={r.banner_url}
          onChange={(e) => onChange({ banner_url: e.target.value })}
          className="og-input h-9"
          placeholder="https://…"
        />
      </Field>
    </div>
  );
}

function Field({
  label,
  id,
  className,
  children,
}: {
  label: string;
  id: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={className}>
      <label htmlFor={id} className="og-label">
        {label}
      </label>
      <div className="mt-1">{children}</div>
    </div>
  );
}

function Icon({
  label,
  danger,
  disabled,
  onClick,
  children,
}: {
  label: string;
  danger?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={`grid size-8 place-items-center rounded-md text-[var(--og-paper-muted)] disabled:opacity-30 max-md:size-11 ${
        danger
          ? "hover:bg-red-500/10 hover:text-red-300"
          : "hover:bg-white/5 hover:text-[var(--og-paper-text)]"
      }`}
    >
      {children}
    </button>
  );
}
