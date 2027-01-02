"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ExternalLink, Search, X } from "lucide-react";
import { STAGE_LABEL } from "@/lib/events/lifecycle";
import type { OversightEvent } from "@/types/api";
import type { LiveStats, Participant } from "@/lib/events/live-stats";
import type { Session } from "@/lib/events/schedule";
import { formatTime } from "@/lib/events/schedule";
import {
  asModal,
  Alert,
  Loading,
  Pill,
  Section,
  Stats,
  Table,
  inputCls,
  num,
  useApi,
  when,
} from "./kit";

type Monitor = {
  generated_at: string;
  totals: {
    events: number;
    ongoing: number;
    upcoming: number;
    pending: number;
    registrations: number;
    confirmed: number;
    attendance: number;
    seats_left: number;
    seats_unknown: number;
    today: number;
  };
  today: OversightEvent[];
  ongoing: OversightEvent[];
  upcoming: OversightEvent[];
  pending: OversightEvent[];
};

/**
 * Live monitoring for every club's events. Read only: the admin can open
 * any event's numbers, participants, check-in activity and schedule, but
 * check-ins are done by the club at the door.
 */
export function LiveMonitoring() {
  const api = useApi<Monitor>("/api/oversight/monitor", { every: 15_000 });
  const [tab, setTab] = useState<"today" | "ongoing" | "upcoming" | "pending">(
    "today"
  );
  const [inspect, setInspect] = useState<OversightEvent | null>(null);

  if (api.error && !api.data) return <Alert>{api.error}</Alert>;
  if (!api.data) return <Loading />;
  const t = api.data.totals;
  const list = api.data[tab];

  return (
    <div className="flex flex-col gap-6">
      <p
        className="flex items-center gap-2 text-xs text-[var(--dz-muted)]"
        aria-live="polite"
      >
        <span className="size-2 rounded-full bg-[var(--dz-ok)]" aria-hidden />
        Live · updated {when(api.data.generated_at)} · refreshes every 15
        seconds
      </p>
      <Stats
        items={[
          { label: "Total events", value: num(t.events), sub: "approved" },
          {
            label: "Ongoing",
            value: num(t.ongoing),
            tone: t.ongoing ? "ok" : undefined,
          },
          { label: "Upcoming", value: num(t.upcoming) },
          {
            label: "Pending approval",
            value: num(t.pending),
            tone: t.pending ? "warn" : undefined,
          },
          {
            label: "Registrations",
            value: num(t.registrations),
            sub: `${num(t.attendance)} checked in`,
          },
          {
            label: "Seats left",
            value: num(t.seats_left),
            sub: t.seats_unknown
              ? `${t.seats_unknown} events have no limit`
              : "upcoming + running",
          },
        ]}
      />

      <div role="tablist" aria-label="Events" className="flex flex-wrap gap-1">
        {(
          [
            ["today", `Today (${api.data.today.length})`],
            ["ongoing", `Ongoing (${api.data.ongoing.length})`],
            ["upcoming", `Next 14 days (${api.data.upcoming.length})`],
            ["pending", `Pending approval (${api.data.pending.length})`],
          ] as const
        ).map(([k, l]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={`h-8 rounded-md px-3 text-xs ${tab === k ? "bg-[var(--dz-surface-3)] text-[var(--dz-text)]" : "text-[var(--dz-muted)] hover:bg-[var(--dz-surface-1)]"}`}
          >
            {l}
          </button>
        ))}
      </div>

      <Table
        head={[
          "Event",
          "Club",
          "When",
          "Registrations",
          "Checked in",
          "Seats left",
          "Status",
          "",
        ]}
        isEmpty={!list.length}
        empty="No events here."
      >
        {list.map((e) => (
          <tr key={e.id}>
            <td className="font-medium text-[var(--dz-text)]">{e.name}</td>
            <td className="text-[var(--dz-muted)]">
              {e.club_name ?? "College"}
            </td>
            <td className="whitespace-nowrap text-xs text-[var(--dz-muted)]">
              {when(e.start_datetime)}
            </td>
            <td className="tabular-nums">
              {num(e.registrations)}
              <span className="text-xs text-[var(--dz-muted)]">
                {" "}
                · {num(e.confirmed)} confirmed
              </span>
            </td>
            <td className="tabular-nums">
              {num(e.attended)}
              {e.confirmed > 0 && (
                <span className="text-xs text-[var(--dz-muted)]">
                  {" "}
                  · {Math.round((e.attended / e.confirmed) * 100)}%
                </span>
              )}
            </td>
            <td className="tabular-nums">
              {e.seats_left === null ? "No limit" : num(e.seats_left)}
            </td>
            <td>
              <Pill
                tone={
                  e.stage === "ongoing"
                    ? "ok"
                    : e.stage === "cancelled"
                      ? "err"
                      : tab === "pending"
                        ? "warn"
                        : "muted"
                }
              >
                {STAGE_LABEL[e.stage]}
              </Pill>
            </td>
            <td className="text-right">
              <button
                type="button"
                onClick={() => setInspect(e)}
                className="text-xs text-[var(--dz-accent)] hover:underline"
              >
                Inspect
              </button>
            </td>
          </tr>
        ))}
      </Table>

      {inspect && (
        <Inspector event={inspect} onClose={() => setInspect(null)} />
      )}
    </div>
  );
}

type Live = {
  generated_at: string;
  stats: LiveStats;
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

const LOG_LABEL: Record<string, string> = {
  check_in: "Checked in",
  duplicate_scan: "Scanned twice",
  rejected_scan: "Pass refused",
  manual_add: "Added by hand",
  remove: "Check-in undone",
  import: "Imported",
};

function Inspector({
  event,
  onClose,
}: {
  event: OversightEvent;
  onClose: () => void;
}) {
  const live = useApi<Live>(`/api/events/${event.id}/live`, { every: 10_000 });
  const sched = useApi<{ sessions: Session[] }>(
    `/api/events/${event.id}/sessions`
  );
  const [q, setQ] = useState("");
  const people = useMemo(() => {
    const n = q.trim().toLowerCase();
    return (live.data?.participants ?? []).filter(
      (p) =>
        !n ||
        [p.name, p.email, p.roll_no, p.department].some(
          (v) => v && String(v).toLowerCase().includes(n)
        )
    );
  }, [live.data, q]);
  const s = live.data?.stats;

  return (
    <dialog
      ref={asModal}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      aria-label={`${event.name} details`}
      className="fixed inset-0 m-0 flex size-full max-h-none max-w-none justify-end bg-black/50 text-[var(--dz-text)]"
      onClick={onClose}
    >
      <div
        className="h-full w-full max-w-3xl overflow-y-auto border-l border-[var(--dz-border)] bg-[var(--dz-bg)] p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-[var(--dz-text)]">
              {event.name}
            </h2>
            <p className="text-xs text-[var(--dz-muted)]">
              {event.club_name ?? "College"} · {when(event.start_datetime)}
              {event.venue ? ` · ${event.venue}` : ""} ·{" "}
              {STAGE_LABEL[event.stage]}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href={`/events/${event.id}`}
              target="_blank"
              className="inline-flex items-center gap-1 text-xs text-[var(--dz-muted)] hover:text-[var(--dz-text)]"
            >
              <ExternalLink className="size-3.5" aria-hidden /> Public page
            </Link>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="rounded-md p-1 text-[var(--dz-muted)] hover:bg-[var(--dz-surface-1)] max-md:-mr-2 max-md:-mt-2 max-md:p-3"
            >
              <X className="size-5" />
            </button>
          </div>
        </div>

        {live.error ? (
          <Alert>{live.error}</Alert>
        ) : !s ? (
          <Loading />
        ) : (
          <div className="flex flex-col gap-6">
            <Stats
              items={[
                { label: "Registrations", value: num(s.total) },
                { label: "Confirmed", value: num(s.confirmed) },
                {
                  label: "Checked in",
                  value: num(s.checkedIn),
                  sub: s.walkIns ? `${s.walkIns} walk-ins` : undefined,
                },
                {
                  label: "Pending",
                  value: num(s.pending),
                  sub: s.waitlist ? `${s.waitlist} waitlist` : undefined,
                },
                {
                  label: "Seats left",
                  value: s.seatsLeft === null ? "No limit" : num(s.seatsLeft),
                  sub: s.capacity ? `of ${s.capacity}` : undefined,
                },
                {
                  label: "Attendance",
                  value:
                    s.attendanceRate === null ? "—" : `${s.attendanceRate}%`,
                },
              ]}
            />

            <div className="grid gap-6 md:grid-cols-2">
              <Section title="Latest check-ins">
                {live.data!.recent.length === 0 ? (
                  <p className="text-sm text-[var(--dz-muted)]">
                    No one checked in yet.
                  </p>
                ) : (
                  <ul className="space-y-1 text-sm">
                    {live.data!.recent.map((r) => (
                      <li key={r.id} className="flex justify-between gap-3">
                        <span className="truncate text-[var(--dz-text)]">
                          {r.name}{" "}
                          <span className="font-mono text-xs text-[var(--dz-muted)]">
                            {r.roll_no}
                          </span>
                        </span>
                        <span className="shrink-0 text-xs text-[var(--dz-muted)]">
                          {r.method.toUpperCase()} · {formatTime(r.at)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Section>
              <Section title="QR check-in activity">
                {live.data!.log === null ? (
                  <p className="text-sm text-[var(--dz-muted)]">
                    Activity history needs the check-in migration.
                  </p>
                ) : live.data!.log.length === 0 ? (
                  <p className="text-sm text-[var(--dz-muted)]">Nothing yet.</p>
                ) : (
                  <ul className="space-y-1 text-sm">
                    {live.data!.log.slice(0, 10).map((l) => (
                      <li key={l.id} className="flex justify-between gap-3">
                        <span
                          className={
                            l.action === "rejected_scan" ||
                            l.action === "duplicate_scan"
                              ? "text-[var(--dz-warn)]"
                              : "text-[var(--dz-text)]"
                          }
                        >
                          {LOG_LABEL[l.action] ?? l.action}
                          {l.name ? ` · ${l.name}` : ""}
                          {l.detail ? ` · ${l.detail}` : ""}
                        </span>
                        <span className="shrink-0 text-xs text-[var(--dz-muted)]">
                          {formatTime(l.created_at)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Section>
            </div>

            <Section title="Schedule">
              {!sched.data ? (
                <Loading />
              ) : sched.data.sessions.length === 0 ? (
                <p className="text-sm text-[var(--dz-muted)]">
                  No sessions added.
                </p>
              ) : (
                <ul className="space-y-1 text-sm">
                  {sched.data.sessions.map((x) => (
                    <li key={x.id} className="flex gap-3">
                      <span className="w-32 shrink-0 tabular-nums text-[var(--dz-muted)]">
                        {formatTime(x.starts_at)}–{formatTime(x.ends_at)}
                      </span>
                      <span className="text-[var(--dz-text)]">
                        {x.title}
                        {x.venue ? (
                          <span className="text-[var(--dz-muted)]">
                            {" "}
                            · {x.venue}
                          </span>
                        ) : null}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            <Section
              title={`Participants · ${num(people.length)}`}
              action={
                <label className="relative">
                  <span className="sr-only">Search participants</span>
                  <Search
                    className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-[var(--dz-muted)]"
                    aria-hidden
                  />
                  <input
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder="Name, roll, branch"
                    className={`${inputCls} w-56 pl-8`}
                  />
                </label>
              }
            >
              <Table
                head={[
                  "Student",
                  "Roll",
                  "Branch",
                  "Registration",
                  "Attendance",
                ]}
                isEmpty={!people.length}
                empty="No participants."
              >
                {people.slice(0, 100).map((p) => (
                  <tr key={p.id}>
                    <td className="text-[var(--dz-text)]">{p.name}</td>
                    <td className="font-mono text-xs">{p.roll_no ?? "—"}</td>
                    <td className="text-[var(--dz-muted)]">
                      {p.department ?? "—"}
                      {p.year ? ` · ${p.year}` : ""}
                    </td>
                    <td>
                      <Pill
                        tone={
                          p.status === "confirmed"
                            ? "ok"
                            : p.status === "rejected"
                              ? "err"
                              : "warn"
                        }
                      >
                        {p.status}
                      </Pill>
                    </td>
                    <td className="text-xs">
                      {p.checked_in_at ? (
                        <span className="text-[var(--dz-ok)]">
                          In · {formatTime(p.checked_in_at)}
                        </span>
                      ) : (
                        <span className="text-[var(--dz-muted)]">Not yet</span>
                      )}
                    </td>
                  </tr>
                ))}
              </Table>
              {people.length > 100 && (
                <p className="mt-2 text-xs text-[var(--dz-muted)]">
                  Showing the first 100. Search to narrow down.
                </p>
              )}
            </Section>
          </div>
        )}
      </div>
    </dialog>
  );
}
