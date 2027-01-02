"use client";

import type React from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Archive,
  ArchiveRestore,
  Check,
  Download,
  EyeOff,
  ExternalLink,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  Trophy,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import logger from "@/lib/logger";
import type { AdminEvent } from "@/types/api";
import type { AdminClub } from "@/types/api";
import type { Winner } from "@/types/api";
import type { Attendee } from "@/types/api";
import { downloadResults } from "@/lib/excel/results-workbook";
import { isScheduled } from "@/lib/events/visibility";
import { StageBadge } from "@/components/events/StageBadge";
import { CategoryBadge } from "@/components/events/CategoryBadge";
import { useCategories } from "@/components/events/useCategories";
import { hasEnded } from "@/lib/events/lifecycle";
import { useSessionState } from "@/lib/session-state";
import { stackLabels } from "@/lib/stack-labels";

const FILTERS = [
  { value: "all", label: "All" },
  { value: "approved", label: "Approved" },
  { value: "review", label: "To review" },
  { value: "rejected", label: "Sent back / hidden" },
  { value: "draft", label: "Drafts" },
  { value: "results", label: "Results sent" },
  { value: "archived", label: "Archived" },
] as const;
type Filter = (typeof FILTERS)[number]["value"];

/** ISO → value for <input type="datetime-local"> in the viewer's time zone. */
function toLocalInput(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatWhen(iso: string | null) {
  if (!iso) return "Date TBA";
  return new Date(iso).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

async function call(url: string, init: RequestInit) {
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...init.headers },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error || "Request failed");
  return body?.data;
}

/**
 * Admin: every event on the site. Add events that go live at once, edit any
 * event, approve or hide it, and delete events nobody has registered for.
 */
export function ManageEvents() {
  const [events, setEvents] = useSessionState<AdminEvent[]>("admin:events", []);
  const [clubs, setClubs] = useSessionState<AdminClub[]>(
    "admin:events:clubs",
    []
  );
  const [status, setStatus] = useSessionState<"loading" | "ready" | "error">(
    "admin:events:status",
    "loading"
  );
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const categories = useCategories();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // null = closed, "new" = add form, otherwise the event being edited.
  const [editing, setEditing] = useState<AdminEvent | "new" | null>(null);
  const [viewing, setViewing] = useState<AdminEvent | null>(null);

  const load = useCallback(async () => {
    try {
      const [ev, cl] = await Promise.all([
        call("/api/admin/events", { cache: "no-store" }),
        call("/api/admin/clubs", { cache: "no-store" }),
      ]);
      setEvents(ev.events);
      setClubs((cl.clubs as AdminClub[]).filter((c) => c.is_active));
      setStatus("ready");
    } catch (e) {
      logger.error("[admin] events load failed:", e);
      setStatus((s) => (s === "ready" ? s : "error"));
    }
  }, [setClubs, setEvents, setStatus]);

  useEffect(() => {
    // Loads once on mount; state is set after the fetch.

    void load();
  }, [load]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return events.filter((e) => {
      // Archived events only show under Archived.
      if ((filter === "archived") !== !!e.archived_at) return false;
      const s = e.status === "pending" ? "pending_approval" : e.status;
      if (filter === "results") {
        if (!e.attended && !e.winners) return false;
      } else if (filter === "review") {
        if (s !== "pending_approval" && s !== "under_review") return false;
      } else if (filter !== "all" && filter !== "archived") {
        if (s !== filter) return false;
      }
      if (category && e.category !== category) return false;
      if (!q) return true;
      return [e.name, e.club_name, e.venue, e.theme]
        .filter(Boolean)
        .some((v) => v!.toLowerCase().includes(q));
    });
  }, [events, filter, query, category]);

  const run = async (id: string, fn: () => Promise<void>) => {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusyId(null);
    }
  };

  const setEventStatus = (ev: AdminEvent, next: "approved" | "rejected") =>
    run(ev.id, async () => {
      if (
        next === "rejected" &&
        !window.confirm(`Hide "${ev.name}" from the site?`)
      )
        return;
      await call(`/api/admin/events/${ev.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: next }),
      });
      setEvents((prev) =>
        prev.map((e) => (e.id === ev.id ? { ...e, status: next } : e))
      );
    });

  /** Lifecycle actions (/api/admin/events/[id]/review). */
  const review = (
    ev: AdminEvent,
    action: "archive" | "unarchive" | "publish_results" | "hide_results"
  ) =>
    run(ev.id, async () => {
      const { event } = await call(`/api/admin/events/${ev.id}/review`, {
        method: "POST",
        body: JSON.stringify({ action }),
      });
      setEvents((prev) =>
        prev.map((e) => (e.id === ev.id ? { ...e, ...event } : e))
      );
      setViewing((v) => (v?.id === ev.id ? { ...v, ...event } : v));
      setNotice(
        {
          archive: `Archived "${ev.name}".`,
          unarchive: `Restored "${ev.name}".`,
          publish_results: `Results of "${ev.name}" are now public.`,
          hide_results: `Results of "${ev.name}" are hidden again.`,
        }[action]
      );
    });

  const remove = (ev: AdminEvent) =>
    run(ev.id, async () => {
      if (
        !window.confirm(
          `Delete "${ev.name}" for good? This can't be undone. (To just take it off the site, use Hide.)`
        )
      )
        return;
      await call(`/api/admin/events/${ev.id}`, { method: "DELETE" });
      setEvents((prev) => prev.filter((e) => e.id !== ev.id));
      setNotice(`Deleted "${ev.name}".`);
    });

  if (status === "loading") {
    return (
      <p className="flex items-center gap-2 text-sm text-[var(--dz-muted)]">
        <Loader2 className="size-4 animate-spin" aria-hidden /> Loading events…
      </p>
    );
  }
  if (status === "error") {
    return (
      <p role="alert" className="text-sm text-[var(--dz-err)]">
        Could not load events.{" "}
        <button type="button" className="underline" onClick={() => load()}>
          Try again
        </button>
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => setEditing("new")}>
          <Plus className="size-4" aria-hidden />
          Add event
        </Button>
        <div className="relative w-full max-w-xs">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-[var(--dz-faint)]"
            aria-hidden
          />
          <Input
            type="search"
            placeholder="Search events or clubs"
            aria-label="Search events"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-8"
          />
        </div>
        <select
          aria-label="Filter by category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="h-9 rounded-md border border-[var(--dz-border)] bg-[var(--dz-surface-1)] px-2 text-sm text-[var(--dz-text)]"
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
        <div className="flex flex-wrap gap-1.5 sm:ml-auto">
          {FILTERS.map((f) => (
            <Button
              key={f.value}
              size="sm"
              variant={filter === f.value ? "default" : "outline"}
              aria-pressed={filter === f.value}
              onClick={() => setFilter(f.value)}
            >
              {f.label}
            </Button>
          ))}
        </div>
      </div>

      {error && (
        <p role="alert" className="text-sm text-[var(--dz-err)]">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm text-[var(--dz-ok)]">
          {notice}
        </p>
      )}

      <div className="relative overflow-x-auto rounded-xl border border-[var(--dz-border)]">
        <table
          className="w-full text-sm tbl-stack tbl-act"
          style={stackLabels([
            "Event",
            "When",
            "Club",
            "Registered",
            "Attended",
            "Status",
            "",
          ])}
        >
          <thead>
            <tr className="border-b border-[var(--dz-border)] text-left text-[var(--dz-muted)]">
              <th className="p-3 font-medium">Event</th>
              <th className="p-3 font-medium">When</th>
              <th className="p-3 font-medium">Club</th>
              <th className="p-3 font-medium">Registered</th>
              <th className="p-3 font-medium">Attended</th>
              <th className="p-3 font-medium">Status</th>
              <th className="p-3 font-medium">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && (
              <tr>
                <td
                  colSpan={7}
                  className="p-6 text-center text-[var(--dz-muted)]"
                >
                  No events here.
                </td>
              </tr>
            )}
            {shown.map((ev) => {
              const busy = busyId === ev.id;
              return (
                <tr
                  key={ev.id}
                  aria-busy={busy}
                  className="border-b border-[var(--dz-border)] last:border-0"
                >
                  <td className="max-w-[280px] p-3">
                    <div className="truncate font-medium text-[var(--dz-text)]">
                      {ev.name}
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 truncate text-xs text-[var(--dz-faint)]">
                      {ev.category ? (
                        <CategoryBadge category={ev.category} />
                      ) : ev.hosted === "iic" ? (
                        "IIC"
                      ) : (
                        ev.theme || ev.event_type
                      )}
                    </div>
                  </td>
                  <td className="p-3 text-[var(--dz-muted)] 2xl:whitespace-nowrap">
                    {formatWhen(ev.start_datetime)}
                  </td>
                  <td className="p-3 text-[var(--dz-muted)]">
                    {ev.club_name ?? "Institution"}
                  </td>
                  <td className="p-3 tabular-nums text-[var(--dz-muted)]">
                    {ev.registrations}
                  </td>
                  <td className="p-3 tabular-nums text-[var(--dz-muted)]">
                    {ev.attended || ev.winners ? (
                      <button
                        type="button"
                        onClick={() => setViewing(ev)}
                        className="inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-[var(--dz-accent,#b57cff)] hover:bg-[var(--dz-surface-3)]"
                      >
                        {ev.attended}
                        {ev.winners > 0 && (
                          <Trophy
                            className="size-3.5"
                            aria-label={`${ev.winners} winners`}
                          />
                        )}
                      </button>
                    ) : (
                      <span className="text-[var(--dz-faint)]">—</span>
                    )}
                  </td>
                  <td className="p-3">
                    <StageBadge event={ev} />
                    {isScheduled(ev) && !ev.archived_at && (
                      <span className="mt-1 block text-xs text-[var(--dz-muted)]">
                        Goes live {formatWhen(ev.publish_at)}
                      </span>
                    )}
                    {ev.results_status === "submitted" && (
                      <span className="mt-1 block text-xs text-[var(--dz-warn)]">
                        Results waiting
                      </span>
                    )}
                  </td>
                  <td className="p-3">
                    <div className="flex justify-end gap-1">
                      <IconAction
                        label={`Open ${ev.name}`}
                        href={`/events/${ev.id}`}
                      >
                        <ExternalLink className="size-4" />
                      </IconAction>
                      <IconAction
                        label={`Results for ${ev.name}`}
                        onClick={() => setViewing(ev)}
                      >
                        <Trophy className="size-4" />
                      </IconAction>
                      <IconAction
                        label={`Edit ${ev.name}`}
                        disabled={busy}
                        onClick={() => setEditing(ev)}
                      >
                        <Pencil className="size-4" />
                      </IconAction>
                      {ev.status === "approved" ? (
                        <IconAction
                          label={`Hide ${ev.name}`}
                          disabled={busy}
                          onClick={() => setEventStatus(ev, "rejected")}
                          className="text-[var(--dz-warn)]"
                        >
                          <EyeOff className="size-4" />
                        </IconAction>
                      ) : (
                        <IconAction
                          label={`Approve ${ev.name}`}
                          disabled={busy}
                          onClick={() => setEventStatus(ev, "approved")}
                          className="text-[var(--dz-ok)]"
                        >
                          <Check className="size-4" />
                        </IconAction>
                      )}
                      {ev.archived_at ? (
                        <IconAction
                          label={`Restore ${ev.name}`}
                          disabled={busy}
                          onClick={() => review(ev, "unarchive")}
                        >
                          <ArchiveRestore className="size-4" />
                        </IconAction>
                      ) : (
                        hasEnded(ev) && (
                          <IconAction
                            label={`Archive ${ev.name}`}
                            disabled={busy}
                            onClick={() => review(ev, "archive")}
                          >
                            <Archive className="size-4" />
                          </IconAction>
                        )
                      )}
                      <IconAction
                        label={`Delete ${ev.name}`}
                        disabled={busy}
                        onClick={() => remove(ev)}
                        className="text-[var(--dz-err)]"
                      >
                        <Trash2 className="size-4" />
                      </IconAction>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <ResultsDialog
        event={viewing}
        onClose={() => setViewing(null)}
        onPublish={(ev, show) =>
          review(ev, show ? "publish_results" : "hide_results")
        }
        busy={!!viewing && busyId === viewing.id}
      />

      <EventForm
        editing={editing}
        clubs={clubs}
        onClose={() => setEditing(null)}
        onSaved={(msg) => {
          setEditing(null);
          setNotice(msg);
          void load();
        }}
      />
    </div>
  );
}

function IconAction({
  label,
  onClick,
  href,
  disabled,
  className = "",
  children,
}: {
  label: string;
  onClick?: () => void;
  href?: string;
  disabled?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const cls = `grid size-8 place-items-center rounded-md text-[var(--dz-muted)] hover:bg-[var(--dz-surface-3)] disabled:opacity-50 ${className}`;
  if (href) {
    return (
      <Link href={href} aria-label={label} title={label} className={cls}>
        {children}
      </Link>
    );
  }
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cls}
    >
      {children}
    </button>
  );
}

function EventForm({
  editing,
  clubs,
  onClose,
  onSaved,
}: {
  editing: AdminEvent | "new" | null;
  clubs: AdminClub[];
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const isNew = editing === "new";
  const ev = editing && editing !== "new" ? editing : null;
  // Remount the form fields for each event so they start from its values.
  const key = isNew ? "new" : (ev?.id ?? "closed");

  return (
    <Dialog open={editing !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isNew ? "Add event" : "Edit event"}</DialogTitle>
        </DialogHeader>
        {editing !== null && (
          <EventFields
            key={key}
            ev={ev}
            clubs={clubs}
            onCancel={onClose}
            onSaved={onSaved}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function EventFields({
  ev,
  clubs,
  onCancel,
  onSaved,
}: {
  ev: AdminEvent | null;
  clubs: AdminClub[];
  onCancel: () => void;
  onSaved: (message: string) => void;
}) {
  const [name, setName] = useState(ev?.name ?? "");
  const [clubId, setClubId] = useState(ev?.club_id ?? "");
  const [start, setStart] = useState(toLocalInput(ev?.start_datetime ?? null));
  const [end, setEnd] = useState(toLocalInput(ev?.end_datetime ?? null));
  const [venue, setVenue] = useState(ev?.venue ?? "");
  const [theme, setTheme] = useState(ev?.theme ?? "");
  const [eventType, setEventType] = useState(ev?.event_type ?? "free");
  const [seats, setSeats] = useState(
    ev?.estimated_participants != null ? String(ev.estimated_participants) : ""
  );
  const [description, setDescription] = useState(ev?.description ?? "");
  const [goLive, setGoLive] = useState(true);
  const [publishAt, setPublishAt] = useState(
    toLocalInput(ev?.publish_at ?? null)
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!start || !end) {
      setError("Set a start and end time.");
      return;
    }
    const startIso = new Date(start).toISOString();
    const endIso = new Date(end).toISOString();
    if (new Date(endIso) < new Date(startIso)) {
      setError("End must be after start.");
      return;
    }
    const payload = {
      name: name.trim(),
      club_id: clubId || null,
      start_datetime: startIso,
      end_datetime: endIso,
      venue: venue.trim() || null,
      theme: theme.trim() || null,
      event_type: eventType,
      estimated_participants: seats ? Number(seats) : null,
      description: description.trim() || null,
      publish_at: publishAt ? new Date(publishAt).toISOString() : null,
      ...(ev ? {} : { status: goLive ? "approved" : "pending_approval" }),
    };
    setBusy(true);
    try {
      await call(ev ? `/api/admin/events/${ev.id}` : "/api/admin/events", {
        method: ev ? "PATCH" : "POST",
        body: JSON.stringify(payload),
      });
      onSaved(
        ev
          ? `Saved "${payload.name}".`
          : !goLive
            ? `Added "${payload.name}" as pending.`
            : publishAt && new Date(publishAt) > new Date()
              ? `Added "${payload.name}". It goes live on ${formatWhen(payload.publish_at)}.`
              : `Added "${payload.name}". It is live now.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  };

  const selectCls =
    "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";

  return (
    <form onSubmit={submit} className="grid gap-4" aria-busy={busy}>
      <div className="grid gap-1.5">
        <Label htmlFor="ev-name">Event name</Label>
        <Input
          id="ev-name"
          required
          minLength={2}
          maxLength={200}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="ev-club">Hosted by</Label>
        <select
          id="ev-club"
          value={clubId}
          onChange={(e) => setClubId(e.target.value)}
          className={selectCls}
        >
          <option value="">Institution (no club)</option>
          {clubs.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name || "Unnamed club"}
            </option>
          ))}
        </select>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="ev-start">Starts</Label>
          <Input
            id="ev-start"
            type="datetime-local"
            required
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="ev-end">Ends</Label>
          <Input
            id="ev-end"
            type="datetime-local"
            required
            value={end}
            min={start || undefined}
            onChange={(e) => setEnd(e.target.value)}
          />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="ev-venue">Venue</Label>
          <Input
            id="ev-venue"
            maxLength={200}
            value={venue}
            onChange={(e) => setVenue(e.target.value)}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="ev-theme">Category / theme</Label>
          <Input
            id="ev-theme"
            maxLength={120}
            placeholder="e.g. Workshop, Technical"
            value={theme}
            onChange={(e) => setTheme(e.target.value)}
          />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="ev-type">Entry</Label>
          <select
            id="ev-type"
            value={eventType}
            onChange={(e) => setEventType(e.target.value)}
            className={selectCls}
          >
            <option value="free">Free</option>
            <option value="paid">Paid</option>
          </select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="ev-seats">Expected attendees</Label>
          <Input
            id="ev-seats"
            type="number"
            min={0}
            max={100000}
            value={seats}
            onChange={(e) => setSeats(e.target.value)}
          />
        </div>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="ev-desc">Description</Label>
        <Textarea
          id="ev-desc"
          rows={4}
          maxLength={5000}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="ev-publish">Go live on the website (optional)</Label>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            id="ev-publish"
            type="datetime-local"
            value={publishAt}
            onChange={(e) => setPublishAt(e.target.value)}
            className="w-auto"
            aria-describedby="ev-publish-help"
          />
          {publishAt && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setPublishAt("")}
            >
              Clear
            </Button>
          )}
        </div>
        <p id="ev-publish-help" className="text-xs text-[var(--dz-muted)]">
          Empty = shows as soon as it&apos;s approved. With a date, the event
          stays hidden from students until then, and registration opens then.
        </p>
      </div>
      {!ev && (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={goLive}
            onChange={(e) => setGoLive(e.target.checked)}
            className="size-4 accent-[var(--dz-accent,#b57cff)]"
          />
          Publish now (skip approval)
        </label>
      )}
      {error && (
        <p role="alert" className="text-sm text-[var(--dz-err)]">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="ghost"
          onClick={onCancel}
          disabled={busy}
        >
          Cancel
        </Button>
        <Button type="submit" disabled={busy}>
          {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {ev ? "Save changes" : "Add event"}
        </Button>
      </div>
    </form>
  );
}

/** Admin view of what a club sent after its event, with Excel download. */
function ResultsDialog({
  event,
  onClose,
  onPublish,
  busy,
}: {
  event: AdminEvent | null;
  onClose: () => void;
  onPublish: (ev: AdminEvent, show: boolean) => void;
  busy: boolean;
}) {
  return (
    <Dialog open={!!event} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Results · {event?.name}</DialogTitle>
        </DialogHeader>
        {event && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[var(--dz-border)] p-3 text-sm">
            <span className="text-[var(--dz-muted)]">
              {event.results_status === "published"
                ? "Winners are shown on the public event page."
                : event.results_status === "submitted"
                  ? "The club sent results. Students see them once you publish."
                  : "No results sent yet."}
            </span>
            {event.results_status === "published" ? (
              <Button
                size="sm"
                variant="outline"
                className="ml-auto"
                disabled={busy}
                onClick={() => onPublish(event, false)}
              >
                <EyeOff className="size-4" aria-hidden /> Hide results
              </Button>
            ) : (
              <Button
                size="sm"
                className="ml-auto"
                disabled={busy || !event.winners || !hasEnded(event)}
                title={
                  !hasEnded(event)
                    ? "After the event ends"
                    : !event.winners
                      ? "No winners yet"
                      : undefined
                }
                onClick={() => onPublish(event, true)}
              >
                <Check className="size-4" aria-hidden /> Publish results
              </Button>
            )}
          </div>
        )}
        {event && <ResultsBody key={event.id} event={event} />}
      </DialogContent>
    </Dialog>
  );
}

function ResultsBody({ event }: { event: AdminEvent }) {
  const [state, setState] = useState<
    | { status: "loading" }
    | { status: "error"; message: string }
    | { status: "ready"; winners: Winner[]; attendees: Attendee[] }
  >({ status: "loading" });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      call(`/api/events/${event.id}/winners`, { cache: "no-store" }),
      call(`/api/events/${event.id}/attendance`, { cache: "no-store" }),
    ])
      .then(([w, a]) => {
        if (!cancelled)
          setState({
            status: "ready",
            winners: w.winners,
            attendees: a.attendees,
          });
      })
      .catch((e) => {
        if (!cancelled)
          setState({
            status: "error",
            message: e instanceof Error ? e.message : "Could not load results.",
          });
      });
    return () => {
      cancelled = true;
    };
  }, [event.id]);

  if (state.status === "loading") {
    return (
      <p className="flex items-center gap-2 text-sm text-[var(--dz-muted)]">
        <Loader2 className="size-4 animate-spin" aria-hidden /> Loading…
      </p>
    );
  }
  if (state.status === "error") {
    return (
      <p role="alert" className="text-sm text-[var(--dz-err)]">
        {state.message}
      </p>
    );
  }

  const { winners, attendees } = state;
  const place = (p: number) => ["1st", "2nd", "3rd"][p - 1] ?? `${p}th`;

  return (
    <div className="grid gap-5 text-sm">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-[var(--dz-muted)]">
          {event.club_name ?? "Institution"} · {attendees.length} attended ·{" "}
          {event.registrations} registered · {winners.length} winners
        </p>
        <Button
          size="sm"
          className="ml-auto"
          disabled={busy || (!attendees.length && !winners.length)}
          onClick={async () => {
            setBusy(true);
            try {
              await downloadResults(
                event.name,
                attendees,
                winners.map((w) => ({
                  position: w.position,
                  prize: w.prize,
                  name: w.name,
                  roll_no: w.roll_no ?? null,
                  team_name: w.team_name,
                  branch: w.branch ?? null,
                  year_of_study: w.year_of_study ?? null,
                  section: w.section ?? null,
                }))
              );
            } catch (e) {
              logger.error("[admin] results export failed:", e);
            } finally {
              setBusy(false);
            }
          }}
        >
          <Download className="size-4" aria-hidden />
          Download Excel
        </Button>
      </div>

      <section>
        <h3 className="mb-2 font-semibold text-[var(--dz-text)]">Winners</h3>
        {winners.length === 0 ? (
          <p className="text-[var(--dz-muted)]">No winners declared yet.</p>
        ) : (
          <div className="relative overflow-x-auto rounded-lg border border-[var(--dz-border)]">
            <table
              className="w-full tbl-stack"
              style={stackLabels([
                "Place",
                "Prize",
                "Name",
                "Roll no",
                "Branch · Year · Sec",
                "Team",
              ])}
            >
              <thead>
                <tr className="border-b border-[var(--dz-border)] text-left text-[var(--dz-muted)]">
                  <th className="p-2 font-medium">Place</th>
                  <th className="p-2 font-medium">Prize</th>
                  <th className="p-2 font-medium">Name</th>
                  <th className="p-2 font-medium">Roll no</th>
                  <th className="p-2 font-medium">Branch · Year · Sec</th>
                  <th className="p-2 font-medium">Team</th>
                </tr>
              </thead>
              <tbody>
                {winners.map((w) => (
                  <tr
                    key={w.id}
                    className="border-b border-[var(--dz-border)] last:border-0"
                  >
                    <td className="p-2">{place(w.position)}</td>
                    <td className="p-2 text-[var(--dz-muted)]">
                      {w.prize ?? "—"}
                    </td>
                    <td className="p-2 text-[var(--dz-text)]">{w.name}</td>
                    <td className="p-2 font-mono text-xs">
                      {w.roll_no ?? "—"}
                    </td>
                    <td className="p-2 text-xs text-[var(--dz-muted)]">
                      {studentLine(w)}
                    </td>
                    <td className="p-2 text-[var(--dz-muted)]">
                      {w.team_name ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <h3 className="mb-2 font-semibold text-[var(--dz-text)]">
          Attendance ({attendees.length})
        </h3>
        {attendees.length === 0 ? (
          <p className="text-[var(--dz-muted)]">No attendance list sent yet.</p>
        ) : (
          <div className="relative max-h-80 overflow-auto rounded-lg border border-[var(--dz-border)]">
            <table
              className="w-full tbl-stack"
              style={stackLabels([
                "Name",
                "Roll no",
                "Branch · Year · Sec",
                "Email",
                "Source",
              ])}
            >
              <thead className="sticky top-0 bg-[var(--dz-surface-1,#0e0f2a)]">
                <tr className="border-b border-[var(--dz-border)] text-left text-[var(--dz-muted)]">
                  <th className="p-2 font-medium">Name</th>
                  <th className="p-2 font-medium">Roll no</th>
                  <th className="p-2 font-medium">Branch · Year · Sec</th>
                  <th className="p-2 font-medium">Email</th>
                  <th className="p-2 font-medium">Source</th>
                </tr>
              </thead>
              <tbody>
                {attendees.map((a) => (
                  <tr
                    key={a.id}
                    className="border-b border-[var(--dz-border)] last:border-0"
                  >
                    <td className="p-2 text-[var(--dz-text)]">{a.name}</td>
                    <td className="p-2 font-mono text-xs">
                      {a.roll_no ?? "—"}
                    </td>
                    <td className="p-2 text-xs text-[var(--dz-muted)]">
                      {studentLine(a)}
                    </td>
                    <td className="p-2 text-[var(--dz-muted)]">
                      {a.email ?? "—"}
                    </td>
                    <td className="p-2 text-[var(--dz-muted)]">
                      {a.participant_id ? "Registered" : "Walk-in"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

/** "CSE · Yr 3 · A", or a dash when nothing is known. */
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
