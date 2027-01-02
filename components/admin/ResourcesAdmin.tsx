"use client";

import type React from "react";

import { useMemo, useState } from "react";
import { AlertTriangle, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RESOURCE_KINDS, RESOURCE_LABEL } from "@/lib/admin/resources";
import type { AdminClub } from "@/types/api";
import {
  selectFit,
  Alert,
  Field,
  Loading,
  NeedsMigration,
  Pill,
  Section,
  Table,
  inputCls,
  selectCls,
  send,
  useApi,
  when,
  type Tone,
} from "./kit";

type Resource = {
  id: string;
  name: string;
  kind: (typeof RESOURCE_KINDS)[number];
  location: string | null;
  capacity: number | null;
  quantity: number;
  notes: string | null;
  is_active: boolean;
};
type Booking = {
  id: string;
  resource_id: string;
  club_id: string | null;
  purpose: string;
  starts_at: string;
  ends_at: string;
  status: "pending" | "approved" | "rejected" | "cancelled";
  remarks: string | null;
  created_at: string;
  resources: { name: string; kind: string; location: string | null } | null;
  clubs: { name: string } | null;
  events: { name: string } | null;
};
type ClashInfo = {
  id: string;
  status: string;
  purpose: string;
  club: string | null;
  starts_at: string;
  ends_at: string;
};

const TONE: Record<Booking["status"], Tone> = {
  pending: "warn",
  approved: "ok",
  rejected: "err",
  cancelled: "muted",
};

/** datetime-local value (IST) → ISO with offset. */
const fromLocal = (v: string) => (v ? `${v}:00+05:30` : "");

/**
 * Venues & resources: booking requests with clash warnings, the booking
 * calendar of each resource, direct assignment, and the resource list.
 */
export function ResourcesAdmin() {
  const [tab, setTab] = useState<"requests" | "calendar" | "assign" | "list">(
    "requests"
  );
  const res = useApi<{ available: boolean; resources: Resource[] }>(
    "/api/admin/resources"
  );

  if (res.error) return <Alert>{res.error}</Alert>;
  if (!res.data) return <Loading />;
  if (!res.data.available)
    return <NeedsMigration file="20261217010000_admin_operations.sql" />;

  return (
    <div className="flex flex-col gap-6">
      <div
        role="tablist"
        aria-label="Resources"
        className="flex flex-wrap gap-1"
      >
        {(
          [
            ["requests", "Booking requests"],
            ["calendar", "Booking calendar"],
            ["assign", "Assign a resource"],
            ["list", `Resources (${res.data.resources.length})`],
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
      {tab === "requests" && <Requests />}
      {tab === "calendar" && <BookingCalendar resources={res.data.resources} />}
      {tab === "assign" && (
        <Assign
          resources={res.data.resources.filter((r) => r.is_active)}
          onDone={() => setTab("calendar")}
        />
      )}
      {tab === "list" && (
        <ResourceList resources={res.data.resources} onDone={res.reload} />
      )}
    </div>
  );
}

function Requests() {
  const [status, setStatus] = useState("pending");
  const api = useApi<{
    bookings: Booking[];
    clashes: Record<string, ClashInfo[]>;
  }>(`/api/admin/bookings?status=${status}`);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const act = async (b: Booking, action: "approve" | "reject" | "cancel") => {
    let remarks: string | undefined;
    if (action !== "approve") {
      const r = window.prompt(
        action === "reject"
          ? "Reason for rejecting:"
          : "Reason for cancelling (optional):"
      );
      if (r === null) return;
      if (action === "reject" && !r.trim()) return;
      remarks = r.trim() || undefined;
    }
    setBusy(b.id);
    setErr(null);
    const res = await send("/api/admin/bookings", "PATCH", {
      id: b.id,
      action,
      ...(remarks ? { remarks } : {}),
    });
    setBusy(null);
    if (!res.ok) return setErr(res.error ?? "Could not save.");
    void api.reload();
  };

  return (
    <div className="flex flex-col gap-3">
      <select
        aria-label="Status"
        value={status}
        onChange={(e) => setStatus(e.target.value)}
        className={selectFit}
      >
        <option value="pending">Waiting</option>
        <option value="approved">Approved</option>
        <option value="rejected">Rejected</option>
        <option value="cancelled">Cancelled</option>
        <option value="all">All</option>
      </select>
      {err && <Alert>{err}</Alert>}
      {api.error ? (
        <Alert>{api.error}</Alert>
      ) : !api.data ? (
        <Loading />
      ) : (
        <Table
          head={["Resource", "When", "Club & purpose", "Status", ""]}
          isEmpty={!api.data.bookings.length}
          empty="No bookings here."
        >
          {api.data.bookings.map((b) => {
            const clash = api.data!.clashes[b.id];
            return (
              <tr key={b.id} aria-busy={busy === b.id}>
                <td className="font-medium text-[var(--dz-text)]">
                  {b.resources?.name}
                  <span className="block text-xs font-normal text-[var(--dz-muted)]">
                    {b.resources?.location}
                  </span>
                </td>
                <td className="whitespace-nowrap text-xs text-[var(--dz-muted)]">
                  {when(b.starts_at)}
                  <br />→ {when(b.ends_at)}
                </td>
                <td>
                  <p className="text-[var(--dz-text)]">
                    {b.clubs?.name ?? "Admin"}
                  </p>
                  <p className="text-xs text-[var(--dz-muted)]">
                    {b.purpose}
                    {b.events?.name ? ` · ${b.events.name}` : ""}
                  </p>
                  {clash && (
                    <p className="mt-1 flex items-start gap-1 text-xs text-[var(--dz-warn)]">
                      <AlertTriangle
                        className="mt-0.5 size-3.5 shrink-0"
                        aria-hidden
                      />
                      Overlaps{" "}
                      {clash
                        .map(
                          (c) =>
                            `${c.club ?? "admin"} (${c.status}, ${when(c.starts_at)})`
                        )
                        .join("; ")}
                    </p>
                  )}
                  {b.remarks && (
                    <p className="mt-1 text-xs text-[var(--dz-muted)]">
                      Remarks: {b.remarks}
                    </p>
                  )}
                </td>
                <td>
                  <Pill tone={TONE[b.status]}>{b.status}</Pill>
                </td>
                <td className="whitespace-nowrap text-right">
                  {b.status === "pending" && (
                    <span className="flex justify-end gap-2">
                      <Button
                        size="sm"
                        onClick={() => act(b, "approve")}
                        disabled={busy === b.id}
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => act(b, "reject")}
                        disabled={busy === b.id}
                        className="text-[var(--dz-err)]"
                      >
                        Reject
                      </Button>
                    </span>
                  )}
                  {b.status === "approved" && (
                    <button
                      type="button"
                      onClick={() => act(b, "cancel")}
                      className="text-xs text-[var(--dz-err)] hover:underline"
                    >
                      Cancel
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </Table>
      )}
      <p className="text-xs text-[var(--dz-muted)]">
        Two approved bookings of one resource can never overlap: the database
        refuses it, even if two admins approve at once.
      </p>
    </div>
  );
}

function BookingCalendar({ resources }: { resources: Resource[] }) {
  const [rid, setRid] = useState(resources[0]?.id ?? "");
  const [from] = useState(() => new Date(Date.now() - 864e5).toISOString());
  const [to] = useState(() => new Date(Date.now() + 30 * 864e5).toISOString());
  const api = useApi<{ bookings: Booking[] }>(
    `/api/admin/bookings?status=all&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`
  );
  const list = useMemo(
    () =>
      (api.data?.bookings ?? []).filter(
        (b) =>
          (!rid || b.resource_id === rid) &&
          (b.status === "approved" || b.status === "pending")
      ),
    [api.data, rid]
  );
  const byDay = useMemo(() => {
    const m = new Map<string, Booking[]>();
    for (const b of list) {
      const d = new Date(new Date(b.starts_at).getTime() + 5.5 * 3600_000)
        .toISOString()
        .slice(0, 10);
      m.set(d, [...(m.get(d) ?? []), b]);
    }
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [list]);

  return (
    <div className="flex flex-col gap-4">
      <select
        aria-label="Resource"
        value={rid}
        onChange={(e) => setRid(e.target.value)}
        className={`${selectCls} max-w-sm`}
      >
        <option value="">All resources</option>
        {resources.map((r) => (
          <option key={r.id} value={r.id}>
            {r.name} · {RESOURCE_LABEL[r.kind]}
          </option>
        ))}
      </select>
      <p className="text-xs text-[var(--dz-muted)]">
        Next 30 days. Approved bookings hold the slot; waiting ones are shown
        for planning.
      </p>
      {!api.data ? (
        <Loading />
      ) : byDay.length === 0 ? (
        <p className="text-sm text-[var(--dz-muted)]">
          Free for the next 30 days.
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          {byDay.map(([d, bs]) => (
            <div key={d}>
              <p className="mb-1 text-xs font-medium text-[var(--dz-muted)]">
                {new Date(`${d}T12:00:00+05:30`).toLocaleDateString("en-IN", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                })}
              </p>
              <ul className="divide-y divide-[var(--dz-border)] rounded-xl border border-[var(--dz-border)]">
                {bs.map((b) => (
                  <li
                    key={b.id}
                    className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2 text-sm"
                  >
                    <span className="w-40 shrink-0 tabular-nums text-[var(--dz-muted)]">
                      {new Date(b.starts_at).toLocaleTimeString("en-IN", {
                        timeZone: "Asia/Kolkata",
                        hour: "numeric",
                        minute: "2-digit",
                      })}{" "}
                      –{" "}
                      {new Date(b.ends_at).toLocaleTimeString("en-IN", {
                        timeZone: "Asia/Kolkata",
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </span>
                    <span className="min-w-0 flex-1 text-[var(--dz-text)]">
                      {!rid && (
                        <span className="text-[var(--dz-muted)]">
                          {b.resources?.name} ·{" "}
                        </span>
                      )}
                      {b.clubs?.name ?? "Admin"} · {b.purpose}
                    </span>
                    <Pill tone={TONE[b.status]}>{b.status}</Pill>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Assign({
  resources,
  onDone,
}: {
  resources: Resource[];
  onDone: () => void;
}) {
  const clubs = useApi<{ clubs: AdminClub[] }>("/api/admin/clubs");
  const [f, setF] = useState({
    resource_id: resources[0]?.id ?? "",
    club_id: "",
    purpose: "",
    start: "",
    end: "",
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const r = await send("/api/admin/bookings", "POST", {
      resource_id: f.resource_id,
      club_id: f.club_id || null,
      purpose: f.purpose.trim(),
      starts_at: fromLocal(f.start),
      ends_at: fromLocal(f.end),
    });
    setBusy(false);
    if (!r.ok) return setErr(r.error ?? "Could not book.");
    onDone();
  };
  if (!resources.length)
    return (
      <p className="text-sm text-[var(--dz-muted)]">Add a resource first.</p>
    );
  return (
    <form onSubmit={submit} className="grid max-w-2xl gap-3 sm:grid-cols-2">
      <Field label="Resource">
        <select
          value={f.resource_id}
          onChange={(e) => setF({ ...f, resource_id: e.target.value })}
          className={selectCls}
        >
          {resources.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="For club (optional)">
        <select
          value={f.club_id}
          onChange={(e) => setF({ ...f, club_id: e.target.value })}
          className={selectCls}
        >
          <option value="">College / admin</option>
          {(clubs.data?.clubs ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Purpose" className="sm:col-span-2">
        <input
          required
          minLength={3}
          maxLength={500}
          value={f.purpose}
          onChange={(e) => setF({ ...f, purpose: e.target.value })}
          className={inputCls}
        />
      </Field>
      <Field label="Starts (IST)">
        <input
          required
          type="datetime-local"
          value={f.start}
          onChange={(e) => setF({ ...f, start: e.target.value })}
          className={inputCls}
        />
      </Field>
      <Field label="Ends (IST)">
        <input
          required
          type="datetime-local"
          value={f.end}
          onChange={(e) => setF({ ...f, end: e.target.value })}
          className={inputCls}
        />
      </Field>
      {err && (
        <div className="sm:col-span-2">
          <Alert>{err}</Alert>
        </div>
      )}
      <div className="sm:col-span-2">
        <Button type="submit" disabled={busy}>
          {busy ? "Booking…" : "Book (approved at once)"}
        </Button>
      </div>
    </form>
  );
}

const EMPTY = {
  name: "",
  kind: "seminar_hall" as Resource["kind"],
  location: "",
  capacity: "",
  quantity: "1",
  notes: "",
};

function ResourceList({
  resources,
  onDone,
}: {
  resources: Resource[];
  onDone: () => void;
}) {
  const [edit, setEdit] = useState<Resource | "new" | null>(null);
  const [f, setF] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const start = (r: Resource | "new") => {
    setErr(null);
    setEdit(r);
    setF(
      r === "new"
        ? EMPTY
        : {
            name: r.name,
            kind: r.kind,
            location: r.location ?? "",
            capacity: r.capacity ? String(r.capacity) : "",
            quantity: String(r.quantity),
            notes: r.notes ?? "",
          }
    );
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const body = {
      name: f.name.trim(),
      kind: f.kind,
      location: f.location.trim(),
      capacity: f.capacity ? Number(f.capacity) : null,
      quantity: Number(f.quantity) || 1,
      notes: f.notes.trim(),
    };
    const r =
      edit === "new"
        ? await send("/api/admin/resources", "POST", body)
        : await send(
            `/api/admin/resources?id=${(edit as Resource).id}`,
            "PATCH",
            body
          );
    setBusy(false);
    if (!r.ok) return setErr(r.error ?? "Could not save.");
    setEdit(null);
    onDone();
  };
  const toggle = async (r: Resource) => {
    const res = await send(`/api/admin/resources?id=${r.id}`, "PATCH", {
      is_active: !r.is_active,
    });
    if (!res.ok) return setErr(res.error ?? "Could not save.");
    onDone();
  };

  return (
    <div className="flex flex-col gap-4">
      {edit ? (
        <form
          onSubmit={save}
          className="grid max-w-2xl gap-3 rounded-xl border border-[var(--dz-border)] p-4 sm:grid-cols-2"
        >
          <Field label="Name">
            <input
              required
              minLength={2}
              maxLength={120}
              value={f.name}
              onChange={(e) => setF({ ...f, name: e.target.value })}
              className={inputCls}
            />
          </Field>
          <Field label="Type">
            <select
              value={f.kind}
              onChange={(e) =>
                setF({ ...f, kind: e.target.value as Resource["kind"] })
              }
              className={selectCls}
            >
              {RESOURCE_KINDS.map((k) => (
                <option key={k} value={k}>
                  {RESOURCE_LABEL[k]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Location">
            <input
              maxLength={160}
              value={f.location}
              onChange={(e) => setF({ ...f, location: e.target.value })}
              className={inputCls}
            />
          </Field>
          <Field label="Seats (for venues)">
            <input
              type="number"
              min={1}
              value={f.capacity}
              onChange={(e) => setF({ ...f, capacity: e.target.value })}
              className={inputCls}
            />
          </Field>
          <Field label="How many">
            <input
              required
              type="number"
              min={1}
              max={1000}
              value={f.quantity}
              onChange={(e) => setF({ ...f, quantity: e.target.value })}
              className={inputCls}
            />
          </Field>
          <Field label="Notes">
            <input
              maxLength={500}
              value={f.notes}
              onChange={(e) => setF({ ...f, notes: e.target.value })}
              className={inputCls}
            />
          </Field>
          {err && (
            <div className="sm:col-span-2">
              <Alert>{err}</Alert>
            </div>
          )}
          <div className="flex gap-2 sm:col-span-2">
            <Button type="submit" disabled={busy}>
              {busy ? "Saving…" : "Save"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setEdit(null)}
              disabled={busy}
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <Button className="w-fit" onClick={() => start("new")}>
          <Plus className="size-4" aria-hidden /> Add resource
        </Button>
      )}
      {err && !edit && <Alert>{err}</Alert>}
      <Section title="All resources">
        <Table
          head={["Name", "Type", "Location", "Seats", "Status", ""]}
          isEmpty={!resources.length}
          empty="No resources yet. Add the auditorium, halls, labs and equipment."
        >
          {resources.map((r) => (
            <tr key={r.id}>
              <td className="font-medium text-[var(--dz-text)]">
                {r.name}
                {r.notes && (
                  <span className="block text-xs font-normal text-[var(--dz-muted)]">
                    {r.notes}
                  </span>
                )}
              </td>
              <td className="text-[var(--dz-muted)]">
                {RESOURCE_LABEL[r.kind]}
              </td>
              <td className="text-[var(--dz-muted)]">{r.location || "—"}</td>
              <td className="tabular-nums">{r.capacity ?? "—"}</td>
              <td>
                <Pill tone={r.is_active ? "ok" : "muted"}>
                  {r.is_active ? "In use" : "Retired"}
                </Pill>
              </td>
              <td className="whitespace-nowrap text-right text-xs">
                <button
                  type="button"
                  onClick={() => start(r)}
                  className="mr-3 text-[var(--dz-accent)] hover:underline"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => toggle(r)}
                  className="text-[var(--dz-muted)] hover:underline"
                >
                  {r.is_active ? "Retire" : "Bring back"}
                </button>
              </td>
            </tr>
          ))}
        </Table>
      </Section>
    </div>
  );
}
