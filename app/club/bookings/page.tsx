"use client";

import type React from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Building2, CalendarCheck, CalendarX } from "lucide-react";
import { EmptyCard, Page, Panel } from "@/components/shell/Page";
import { clubApi } from "@/components/club/clubApi";
import { RESOURCE_LABEL, type RESOURCE_KINDS } from "@/lib/admin/resources";
import { useSessionState } from "@/lib/session-state";
import { stackLabels } from "@/lib/stack-labels";

type Resource = {
  id: string;
  name: string;
  kind: (typeof RESOURCE_KINDS)[number];
  location: string | null;
  capacity: number | null;
  notes: string | null;
};
type Busy = {
  id: string;
  resource_id: string;
  starts_at: string;
  ends_at: string;
  purpose: string;
  clubs: { name: string } | null;
};
type Booking = {
  id: string;
  resource_id: string;
  purpose: string;
  starts_at: string;
  ends_at: string;
  status: "pending" | "approved" | "rejected" | "cancelled";
  remarks: string | null;
  resources: { name: string } | null;
  events: { name: string } | null;
};
type EventOpt = { id: string; name: string };

const PILL = {
  pending: "og-pill og-pill--wait",
  approved: "og-pill og-pill--ok",
  rejected: "og-pill og-pill--bad",
  cancelled: "og-pill",
};
const t = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });

/** Book halls, labs and equipment. The admin approves; no double booking. */
export default function ClubBookingsPage() {
  const [res, setRes] = useSessionState<{
    available: boolean;
    resources: Resource[];
    busy: Busy[];
  } | null>("club:bookings:resources", null);
  const [mine, setMine] = useSessionState<Booking[] | null>(
    "club:bookings",
    null
  );
  const [events, setEvents] = useSessionState<EventOpt[]>(
    "club:event-options",
    []
  );
  const [f, setF] = useSessionState("club:bookings:form", {
    resource_id: "",
    event_id: "",
    purpose: "",
    start: "",
    end: "",
  });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const [r, m] = await Promise.all([
        clubApi<{ available: boolean; resources: Resource[]; busy: Busy[] }>(
          "/api/resources"
        ),
        clubApi<{ bookings: Booking[] }>("/api/club/bookings"),
      ]);
      setRes(r);
      setMine(m.bookings);
      setF((x) =>
        x.resource_id || !r.resources[0]
          ? x
          : { ...x, resource_id: r.resources[0].id }
      );
    } catch (e) {
      setMsg({
        ok: false,
        text: e instanceof Error ? e.message : "Could not load",
      });
    }
  }, [setF, setMine, setRes]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    clubApi<{ events: EventOpt[] }>("/api/club/activity")
      .then((d) => setEvents(d.events ?? []))
      .catch(() => {});
  }, [load, setEvents]);

  const taken = useMemo(
    () => (res?.busy ?? []).filter((b) => b.resource_id === f.resource_id),
    [res, f.resource_id]
  );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      await clubApi("/api/club/bookings", {
        method: "POST",
        body: JSON.stringify({
          resource_id: f.resource_id,
          event_id: f.event_id || null,
          purpose: f.purpose.trim(),
          starts_at: `${f.start}:00+05:30`,
          ends_at: `${f.end}:00+05:30`,
        }),
      });
      setMsg({
        ok: true,
        text: "Request sent. The college admin will approve or reject it.",
      });
      setF({ ...f, purpose: "", start: "", end: "" });
      void load();
    } catch (err) {
      setMsg({
        ok: false,
        text: err instanceof Error ? err.message : "Could not send",
      });
    } finally {
      setBusy(false);
    }
  };

  const cancel = async (b: Booking) => {
    if (!confirm(`Cancel the booking of ${b.resources?.name}?`)) return;
    try {
      await clubApi(`/api/club/bookings?id=${b.id}`, {
        method: "PATCH",
        body: JSON.stringify({ action: "cancel" }),
      });
      void load();
    } catch (err) {
      setMsg({
        ok: false,
        text: err instanceof Error ? err.message : "Could not cancel",
      });
    }
  };

  return (
    <Page
      title="Venues & equipment"
      sub="Ask for a hall, lab or equipment. You'll see here when the college approves it."
    >
      {!res && msg && !msg.ok ? (
        <p role="alert" className="og-note og-note--err">
          {msg.text}
          <button
            type="button"
            onClick={() => void load()}
            className="ml-auto underline"
          >
            Retry
          </button>
        </p>
      ) : !res ? (
        <div
          role="status"
          aria-label="Loading"
          className="og-skel h-64 rounded-xl"
        />
      ) : !res.available || res.resources.length === 0 ? (
        <EmptyCard
          Icon={Building2}
          title="No venues or equipment listed yet"
          text="Ask the college admin to add them."
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          <Panel title="New booking" className="lg:col-span-2">
            <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
              <label className="sm:col-span-2">
                <span className="og-label">Venue or equipment</span>
                <select
                  value={f.resource_id}
                  onChange={(e) => setF({ ...f, resource_id: e.target.value })}
                  className="og-input"
                >
                  {res.resources.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} · {RESOURCE_LABEL[r.kind]}
                      {r.capacity ? ` · ${r.capacity} seats` : ""}
                    </option>
                  ))}
                </select>
              </label>
              <label className="sm:col-span-2">
                <span className="og-label">For event (optional)</span>
                <select
                  value={f.event_id}
                  onChange={(e) => setF({ ...f, event_id: e.target.value })}
                  className="og-input"
                >
                  <option value="">Not for one event</option>
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="sm:col-span-2">
                <span className="og-label">Purpose</span>
                <input
                  required
                  minLength={3}
                  maxLength={500}
                  value={f.purpose}
                  onChange={(e) => setF({ ...f, purpose: e.target.value })}
                  className="og-input"
                />
              </label>
              <label>
                <span className="og-label">From (IST)</span>
                <input
                  required
                  type="datetime-local"
                  value={f.start}
                  onChange={(e) => setF({ ...f, start: e.target.value })}
                  className="og-input"
                />
              </label>
              <label>
                <span className="og-label">To (IST)</span>
                <input
                  required
                  type="datetime-local"
                  value={f.end}
                  onChange={(e) => setF({ ...f, end: e.target.value })}
                  className="og-input"
                />
              </label>
              {msg && (
                <p
                  role={msg.ok ? "status" : "alert"}
                  className={`text-sm sm:col-span-2 ${msg.ok ? "text-emerald-400" : "text-red-400"}`}
                >
                  {msg.text}
                </p>
              )}
              <div className="sm:col-span-2">
                <button type="submit" className="og-btn" disabled={busy}>
                  {busy ? "Sending…" : "Request booking"}
                </button>
              </div>
            </form>
          </Panel>
          <Panel title="Already booked (next 60 days)">
            {taken.length === 0 ? (
              <EmptyCard
                bare
                Icon={CalendarCheck}
                title="Free"
                text="No bookings for this one yet."
              />
            ) : (
              <ul className="max-h-80 space-y-3 overflow-y-auto text-sm">
                {taken.map((b) => (
                  <li key={b.id}>
                    <span className="tabular-nums">{t(b.starts_at)}</span> →{" "}
                    <span className="tabular-nums">{t(b.ends_at)}</span>
                    <span className="block text-xs text-[var(--og-paper-muted)]">
                      {b.clubs?.name ?? "College"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      )}

      {mine && (
        <Panel title="Your bookings" count={mine.length}>
          {mine.length === 0 ? (
            <EmptyCard
              bare
              Icon={CalendarX}
              title="No bookings yet"
              text="Requests you send show here with their status."
            />
          ) : (
            <div className="-mx-5 -mb-5 max-md:-mx-4 max-md:-mb-4 overflow-x-auto">
              <table
                className="og-table tbl-stack tbl-act"
                style={stackLabels(["What", "When", "Purpose", "Status", ""])}
              >
                <thead>
                  <tr>
                    <th>What</th>
                    <th>When</th>
                    <th>Purpose</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {mine.map((b) => (
                    <tr key={b.id}>
                      <td>{b.resources?.name}</td>
                      <td className="whitespace-nowrap text-xs">
                        {t(b.starts_at)} → {t(b.ends_at)}
                      </td>
                      <td className="text-xs">
                        {b.purpose}
                        {b.events?.name ? ` · ${b.events.name}` : ""}
                        {b.remarks && (
                          <span className="block text-[var(--og-paper-muted)]">
                            College: {b.remarks}
                          </span>
                        )}
                      </td>
                      <td>
                        <span className={PILL[b.status]}>{b.status}</span>
                      </td>
                      <td className="text-right">
                        {(b.status === "pending" || b.status === "approved") &&
                          new Date(b.starts_at) > new Date() && (
                            <button
                              type="button"
                              className="og-ghost text-xs"
                              onClick={() => cancel(b)}
                            >
                              Cancel
                            </button>
                          )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}
    </Page>
  );
}
