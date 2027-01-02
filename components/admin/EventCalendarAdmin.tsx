"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/data/client";
import { STAGE_LABEL, categoryLabel, type Stage } from "@/lib/events/lifecycle";
import type { OversightEvent } from "@/types/api";
import type { Clash } from "@/lib/admin/governance";
import { ReviewDialog, type ReviewEvent } from "./ReviewDialog";
import {
  Alert,
  Loading,
  Pill,
  Section,
  selectCls,
  useApi,
  when,
  type Tone,
} from "./kit";

type View = "month" | "week" | "day";
type Group = "pending" | "upcoming" | "ongoing" | "completed" | "closed";

type Data = {
  events: OversightEvent[];
  clashes: Clash[];
  bookingClashes:
    | {
        resource: string;
        a: { purpose: string; club: string | null; starts_at: string };
        b: { purpose: string; club: string | null; starts_at: string };
      }[]
    | null;
};

const GROUP_OF: Partial<Record<Stage, Group>> = {
  submitted: "pending",
  under_review: "pending",
  approved: "upcoming",
  published: "upcoming",
  registration_open: "upcoming",
  registration_closed: "upcoming",
  ongoing: "ongoing",
  completed: "completed",
  results_published: "completed",
  rejected: "closed",
  cancelled: "closed",
  archived: "closed",
  draft: "closed",
};

const GROUP: Record<Group, { label: string; tone: Tone; dot: string }> = {
  pending: {
    label: "Pending approval",
    tone: "warn",
    dot: "bg-[var(--dz-warn)]",
  },
  upcoming: { label: "Upcoming", tone: "accent", dot: "bg-[var(--dz-accent)]" },
  ongoing: { label: "Ongoing", tone: "ok", dot: "bg-[var(--dz-ok)]" },
  completed: { label: "Completed", tone: "muted", dot: "bg-[var(--dz-muted)]" },
  closed: {
    label: "Rejected / cancelled",
    tone: "err",
    dot: "bg-[var(--dz-err)]",
  },
};

const TZ = "Asia/Kolkata";
/** YYYY-MM-DD in college time. */
const ymd = (d: Date) =>
  new Date(d.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 864e5);
/** Midday IST of a YYYY-MM-DD, a safe anchor for date maths. */
const noon = (s: string) => new Date(`${s}T12:00:00+05:30`);
const weekday = (s: string) => noon(s).getUTCDay(); // 0 = Sunday

function rangeOf(view: View, anchor: string) {
  if (view === "day") return { from: anchor, to: anchor };
  if (view === "week") {
    const start = ymd(addDays(noon(anchor), -((weekday(anchor) + 6) % 7)));
    return { from: start, to: ymd(addDays(noon(start), 6)) };
  }
  const first = `${anchor.slice(0, 7)}-01`;
  const start = ymd(addDays(noon(first), -((weekday(first) + 6) % 7)));
  return { from: start, to: ymd(addDays(noon(start), 41)) };
}

function shift(view: View, anchor: string, dir: 1 | -1) {
  if (view === "day") return ymd(addDays(noon(anchor), dir));
  if (view === "week") return ymd(addDays(noon(anchor), 7 * dir));
  const [y, m] = anchor.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + dir, 1, 12));
  return d.toISOString().slice(0, 10);
}

const fmt = (s: string, o: Intl.DateTimeFormatOptions) =>
  noon(s).toLocaleDateString("en-IN", { timeZone: TZ, ...o });
const time = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleTimeString("en-IN", {
        timeZone: TZ,
        hour: "numeric",
        minute: "2-digit",
      })
    : "";

/**
 * College-wide event calendar: month, week and day views, filters, and
 * clash warnings (same venue at overlapping times, duplicate submissions,
 * overlapping resource bookings). Clicking an event opens its review.
 */
export function EventCalendarAdmin({
  readOnly = false,
}: {
  /** Faculty: clicking opens the public event page, no review actions. */
  readOnly?: boolean;
}) {
  const [view, setView] = useState<View>("month");
  const [anchor, setAnchor] = useState(() => ymd(new Date()));
  const [f, setF] = useState({
    club: "",
    dept: "",
    cat: "",
    venue: "",
    group: "",
  });
  const [open, setOpen] = useState<ReviewEvent | null>(null);
  const [openErr, setOpenErr] = useState<string | null>(null);

  const r = rangeOf(view, anchor);
  const api = useApi<Data>(
    `/api/oversight/events?from=${encodeURIComponent(`${r.from}T00:00:00+05:30`)}&to=${encodeURIComponent(`${r.to}T23:59:59+05:30`)}`
  );

  const events = useMemo(
    () =>
      (api.data?.events ?? []).filter(
        (e) =>
          e.start_datetime &&
          e.stage !== "draft" &&
          (!f.club || e.club_id === f.club) &&
          (!f.dept || e.department === f.dept) &&
          (!f.cat || e.category === f.cat) &&
          (!f.venue || (e.venue ?? "").toLowerCase() === f.venue) &&
          (!f.group || GROUP_OF[e.stage] === f.group)
      ),
    [api.data, f]
  );
  const options = useMemo(() => {
    const all = api.data?.events ?? [];
    const uniq = (xs: (string | null)[]) =>
      [...new Set(xs.filter(Boolean) as string[])].sort();
    return {
      clubs: [
        ...new Map(
          all
            .filter((e) => e.club_id)
            .map((e) => [e.club_id!, e.club_name ?? "Club"])
        ).entries(),
      ].sort((a, b) => a[1].localeCompare(b[1])),
      depts: uniq(all.map((e) => e.department)),
      cats: uniq(all.map((e) => e.category)),
      venues: uniq(all.map((e) => (e.venue ? e.venue.toLowerCase() : null))),
    };
  }, [api.data]);

  const byDay = useMemo(() => {
    const m = new Map<string, OversightEvent[]>();
    for (const e of events) {
      const start = ymd(new Date(e.start_datetime!));
      const end = e.end_datetime ? ymd(new Date(e.end_datetime)) : start;
      // Multi-day events show on each day (capped at two weeks).
      for (
        let d = start, i = 0;
        d <= end && i < 14;
        d = ymd(addDays(noon(d), 1)), i++
      ) {
        m.set(d, [...(m.get(d) ?? []), e]);
      }
    }
    return m;
  }, [events]);

  const clashIds = useMemo(() => {
    const s = new Set<string>();
    for (const c of api.data?.clashes ?? []) {
      s.add(c.a.id);
      s.add(c.b.id);
    }
    return s;
  }, [api.data]);

  const openEvent = async (id: string) => {
    setOpenErr(null);
    if (readOnly) {
      window.open(`/events/${id}`, "_blank", "noopener");
      return;
    }
    const { data, error } = await db
      .from("events")
      .select("*, clubs(name)")
      .eq("id", id)
      .single();
    if (error || !data) return setOpenErr("Could not open that event.");
    setOpen(data as unknown as ReviewEvent);
  };

  const days: string[] = [];
  for (let d = r.from; d <= r.to; d = ymd(addDays(noon(d), 1))) days.push(d);
  const today = ymd(new Date());
  const title =
    view === "month"
      ? fmt(anchor, { month: "long", year: "numeric" })
      : view === "week"
        ? `${fmt(r.from, { day: "numeric", month: "short" })} – ${fmt(r.to, { day: "numeric", month: "short", year: "numeric" })}`
        : fmt(anchor, {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric",
          });

  const Chip = ({ e }: { e: OversightEvent }) => {
    const g = GROUP[GROUP_OF[e.stage] ?? "closed"];
    return (
      <button
        type="button"
        onClick={() => openEvent(e.id)}
        title={`${e.name} · ${e.club_name ?? ""} · ${STAGE_LABEL[e.stage]}`}
        className="flex w-full items-center gap-1.5 truncate rounded px-1 py-0.5 text-left text-[11px] text-[var(--dz-text)] hover:bg-[var(--dz-surface-2)] max-md:min-h-10 max-md:text-sm"
      >
        <span
          className={`size-1.5 shrink-0 rounded-full ${g.dot}`}
          aria-hidden
        />
        {clashIds.has(e.id) && (
          <AlertTriangle
            className="size-3 shrink-0 text-[var(--dz-warn)]"
            aria-label="Clash"
          />
        )}
        <span className="truncate">
          <span className="tabular-nums text-[var(--dz-muted)]">
            {time(e.start_datetime)}
          </span>{" "}
          {e.name}
        </span>
      </button>
    );
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <Button
            size="icon"
            variant="outline"
            aria-label="Previous"
            onClick={() => setAnchor(shift(view, anchor, -1))}
          >
            <ChevronLeft className="size-4" />
          </Button>
          <Button size="sm" variant="outline" onClick={() => setAnchor(today)}>
            Today
          </Button>
          <Button
            size="icon"
            variant="outline"
            aria-label="Next"
            onClick={() => setAnchor(shift(view, anchor, 1))}
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
        <h2
          className="text-base font-semibold text-[var(--dz-text)] md:min-w-48"
          aria-live="polite"
        >
          {title}
        </h2>
        <div role="group" aria-label="View" className="ml-auto flex gap-1">
          {(["month", "week", "day"] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => setView(v)}
              className={`h-8 rounded-md px-3 text-xs capitalize max-md:h-10 max-md:text-sm ${view === v ? "bg-[var(--dz-surface-3)] text-[var(--dz-text)]" : "text-[var(--dz-muted)] hover:bg-[var(--dz-surface-1)]"}`}
            >
              {v}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {[
          ["club", "All clubs", options.clubs.map(([id, n]) => [id, n])],
          ["dept", "All departments", options.depts.map((d) => [d, d])],
          [
            "cat",
            "All categories",
            options.cats.map((c) => [c, categoryLabel(c) ?? c]),
          ],
          ["venue", "All venues", options.venues.map((v) => [v, v])],
          [
            "group",
            "Any status",
            Object.entries(GROUP).map(([k, v]) => [k, v.label]),
          ],
        ].map(([key, all, opts]) => (
          <select
            key={key as string}
            aria-label={all as string}
            value={f[key as keyof typeof f]}
            onChange={(e) => setF({ ...f, [key as string]: e.target.value })}
            className={selectCls}
          >
            <option value="">{all as string}</option>
            {(opts as string[][]).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        ))}
      </div>

      <div className="flex flex-wrap gap-3 text-xs text-[var(--dz-muted)]">
        {Object.values(GROUP).map((g) => (
          <span key={g.label} className="flex items-center gap-1.5">
            <span className={`size-2 rounded-full ${g.dot}`} aria-hidden />
            {g.label}
          </span>
        ))}
        <span className="flex items-center gap-1.5">
          <AlertTriangle className="size-3 text-[var(--dz-warn)]" aria-hidden />{" "}
          Clash
        </span>
      </div>

      {api.error && <Alert>{api.error}</Alert>}
      {openErr && <Alert>{openErr}</Alert>}
      {!api.data ? (
        <Loading />
      ) : view === "month" ? (
        <div className="relative overflow-x-auto">
          <div className="grid grid-cols-7 gap-px md:min-w-[700px] overflow-hidden rounded-xl border border-[var(--dz-border)] bg-[var(--dz-border)]">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
              <div
                key={d}
                className="bg-[var(--dz-surface-1)] px-2 py-1.5 text-xs font-medium text-[var(--dz-muted)] max-md:px-0 max-md:text-center"
              >
                {d}
              </div>
            ))}
            {days.map((d) => {
              const list = byDay.get(d) ?? [];
              const out = d.slice(0, 7) !== anchor.slice(0, 7);
              return (
                <div
                  key={d}
                  className={`relative min-h-24 p-1 max-md:min-h-14 ${out ? "bg-[var(--dz-surface-2)]" : "bg-[var(--dz-bg)]"}`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setAnchor(d);
                      setView("day");
                    }}
                    className={`mb-0.5 grid size-6 place-items-center rounded-full text-xs tabular-nums max-md:mx-auto max-md:size-7 max-md:text-sm max-md:after:absolute max-md:after:inset-0 ${d === today ? "bg-[var(--dz-accent)] font-semibold text-white" : "text-[var(--dz-muted)] hover:bg-[var(--dz-surface-2)]"}`}
                    aria-label={`Open ${fmt(d, { day: "numeric", month: "long" })}${list.length ? `, ${list.length} event${list.length === 1 ? "" : "s"}` : ""}`}
                  >
                    {Number(d.slice(8))}
                  </button>
                  {/* A phone column is too narrow for names: dots here, the
                      names in the day view that the cell opens. */}
                  <span
                    className="flex justify-center gap-1 md:hidden"
                    aria-hidden
                  >
                    {list.slice(0, 3).map((e) => (
                      <span
                        key={e.id}
                        className={`size-1.5 rounded-full ${clashIds.has(e.id) ? "bg-[var(--dz-warn)]" : GROUP[GROUP_OF[e.stage] ?? "closed"].dot}`}
                      />
                    ))}
                  </span>
                  <div className="max-md:hidden">
                    {list.slice(0, 3).map((e) => (
                      <Chip key={e.id} e={e} />
                    ))}
                  </div>
                  {list.length > 3 && (
                    <button
                      type="button"
                      onClick={() => {
                        setAnchor(d);
                        setView("day");
                      }}
                      className="px-1 text-[11px] text-[var(--dz-accent)] hover:underline max-md:hidden"
                    >
                      +{list.length - 3} more
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className={view === "week" ? "grid gap-3 md:grid-cols-7" : ""}>
          {days.map((d) => {
            const list = (byDay.get(d) ?? []).sort((a, b) =>
              (a.start_datetime ?? "").localeCompare(b.start_datetime ?? "")
            );
            return (
              <div key={d} className="min-w-0">
                <p
                  className={`mb-1.5 text-xs font-medium ${d === today ? "text-[var(--dz-accent)]" : "text-[var(--dz-muted)]"}`}
                >
                  {fmt(
                    d,
                    view === "week"
                      ? { weekday: "short", day: "numeric" }
                      : { weekday: "long", day: "numeric", month: "long" }
                  )}
                </p>
                {list.length === 0 ? (
                  <p className="text-xs text-[var(--dz-faint)]">No events</p>
                ) : view === "week" ? (
                  <div className="space-y-0.5">
                    {list.map((e) => (
                      <Chip key={e.id} e={e} />
                    ))}
                  </div>
                ) : (
                  <ul className="divide-y divide-[var(--dz-border)] rounded-xl border border-[var(--dz-border)]">
                    {list.map((e) => (
                      <li key={e.id}>
                        <button
                          type="button"
                          onClick={() => openEvent(e.id)}
                          className="grid w-full gap-x-4 gap-y-1 px-4 py-3 text-left text-sm hover:bg-[var(--dz-surface-1)] sm:grid-cols-[8rem_minmax(0,1fr)_auto]"
                        >
                          <span className="tabular-nums text-[var(--dz-muted)]">
                            {time(e.start_datetime)}
                            {e.end_datetime ? ` – ${time(e.end_datetime)}` : ""}
                          </span>
                          <span className="min-w-0">
                            <span className="font-medium text-[var(--dz-text)]">
                              {e.name}
                              {clashIds.has(e.id) && (
                                <AlertTriangle
                                  className="ml-1.5 inline size-3.5 text-[var(--dz-warn)]"
                                  aria-label="Clash"
                                />
                              )}
                            </span>
                            <span className="block text-xs text-[var(--dz-muted)]">
                              {[
                                e.club_name,
                                e.venue,
                                e.department,
                                categoryLabel(e.category),
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </span>
                          </span>
                          <Pill
                            tone={GROUP[GROUP_OF[e.stage] ?? "closed"].tone}
                          >
                            {STAGE_LABEL[e.stage]}
                          </Pill>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}

      {api.data &&
        (api.data.clashes.length > 0 ||
          (api.data.bookingClashes?.length ?? 0) > 0) && (
          <Section
            title={`Clashes in this view · ${api.data.clashes.length + (api.data.bookingClashes?.length ?? 0)}`}
          >
            <ul className="space-y-2 text-sm">
              {api.data.clashes.map((c, i) => (
                <li
                  key={i}
                  className="flex flex-wrap items-start gap-2 rounded-lg border border-[var(--dz-border)] px-3 py-2"
                >
                  <Pill tone="warn">
                    {c.kind === "venue" ? "Same venue" : "Duplicate"}
                  </Pill>
                  <span className="min-w-0 flex-1 text-[var(--dz-text)]">
                    <button
                      type="button"
                      className="hover:underline"
                      onClick={() => openEvent(c.a.id)}
                    >
                      {c.a.name}
                    </button>{" "}
                    <span className="text-[var(--dz-muted)]">({c.a.club})</span>{" "}
                    and{" "}
                    <button
                      type="button"
                      className="hover:underline"
                      onClick={() => openEvent(c.b.id)}
                    >
                      {c.b.name}
                    </button>{" "}
                    <span className="text-[var(--dz-muted)]">({c.b.club})</span>
                    <span className="block text-xs text-[var(--dz-muted)]">
                      {c.kind === "venue" ? `${c.a.venue} · ` : ""}
                      {when(c.a.start)} and {when(c.b.start)}
                    </span>
                  </span>
                </li>
              ))}
              {(api.data.bookingClashes ?? []).map((c, i) => (
                <li
                  key={`b${i}`}
                  className="flex flex-wrap items-start gap-2 rounded-lg border border-[var(--dz-border)] px-3 py-2"
                >
                  <Pill tone="warn">Booking</Pill>
                  <span className="min-w-0 flex-1 text-[var(--dz-text)]">
                    {c.resource}: {c.a.purpose} ({c.a.club ?? "admin"}) and{" "}
                    {c.b.purpose} ({c.b.club ?? "admin"})
                    <span className="block text-xs text-[var(--dz-muted)]">
                      {when(c.a.starts_at)} and {when(c.b.starts_at)} · decide
                      in Venues &amp; resources
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </Section>
        )}

      <ReviewDialog
        event={open}
        onClose={() => setOpen(null)}
        onDone={() => {
          setOpen(null);
          void api.reload();
        }}
      />
    </div>
  );
}
