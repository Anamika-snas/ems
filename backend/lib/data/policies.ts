/**
 * lib/data/policies.ts
 *
 * Row rules for the data gateway (/api/data). The app signs people in with
 * next-auth, so Postgres RLS can't tell who is calling; instead every browser
 * read of private data and every browser write goes through the gateway, and
 * these rules decide row by row, the way RLS policies would:
 *
 *   admin    everything
 *   faculty  IIC events (hosted = 'iic') and their child rows; reads all events
 *   club     its own club row, its own events and their child rows
 *   student  its own registrations; nothing else through the gateway
 *
 * Public data (live events, active clubs) is still read straight from
 * Supabase with the anon key; the database only allows that read.
 */

import type { Actor } from "@/lib/auth/actor";

export type Row = Record<string, unknown>;

/** The event facts rules need. */
export type EventFacts = {
  id: string;
  club_id: string | null;
  hosted: string | null;
  status: string | null;
};

export type Ctx = {
  actor: Actor;
  /** Filled by the gateway before rules run (event_id → facts). */
  events: Map<string, EventFacts>;
};

export class Denied extends Error {}

export type Action = "select" | "insert" | "update" | "delete" | "upsert";

export type Policy = {
  actions: Action[];
  /** Column naming the event a row belongs to (child tables). */
  eventCol?: string;
  /** Columns every read must include so `read` can decide. */
  readCols?: string[];
  read: (ctx: Ctx, row: Row) => boolean;
  /** May this row exist / be changed by the caller (checked before and after). */
  write: (ctx: Ctx, row: Row) => boolean;
  /** Delete rule when it differs from write. */
  remove?: (ctx: Ctx, row: Row) => boolean;
  /** Fix up a new row (force owner fields); throw Denied to refuse. */
  prepareInsert?: (ctx: Ctx, row: Row) => Row;
  /** Fix up an update's values; throw Denied to refuse. */
  prepareUpdate?: (ctx: Ctx, values: Row) => Row;
  /** Per-row check of an update against the row as it is now. */
  checkUpdate?: (ctx: Ctx, before: Row, values: Row) => void;
};

// ── Helpers ────────────────────────────────────────────────────────────────

const isAdmin = (c: Ctx) => c.actor.role === "admin";
const isStaff = (c: Ctx) =>
  c.actor.role === "admin" || c.actor.role === "faculty";

/** Can the caller manage this event (edit it, see its registrations…)? */
export function managesEvent(ctx: Ctx, ev: EventFacts | undefined | null) {
  if (!ev) return false;
  const { role, id } = ctx.actor;
  if (role === "admin") return true;
  if (role === "club") return !!ev.club_id && ev.club_id === id;
  if (role === "faculty") return ev.hosted === "iic";
  return false;
}

function eventOf(ctx: Ctx, row: Row, col = "event_id") {
  const id = row[col];
  return typeof id === "string" ? ctx.events.get(id) : undefined;
}

const managesRowEvent = (ctx: Ctx, row: Row) =>
  managesEvent(ctx, eventOf(ctx, row));

/** Own club: a club account's club row has the same id as the user. */
const ownsClub = (ctx: Ctx, clubId: unknown) =>
  isAdmin(ctx) || (ctx.actor.role === "club" && clubId === ctx.actor.id);

/** Drops keys only the admin may set. */
function without(values: Row, keys: string[]) {
  const out = { ...values };
  for (const k of keys) delete out[k];
  return out;
}

/** Club / faculty may only move an event between draft and submitted. */
const CLUB_STATUSES = new Set(["draft", "pending_approval"]);

/** Set only by the review / results / archive routes, never by the browser. */
const WORKFLOW_KEYS = [
  "submitted_at",
  "reviewed_at",
  "reviewed_by",
  "review_feedback",
  "results_status",
  "results_published_at",
  "archived_at",
  "approved_details",
  "cancelled_at",
  "cancel_reason",
  "changes_requested_at",
];

function eventAsFacts(row: Row): EventFacts {
  return {
    id: String(row.id ?? ""),
    club_id: (row.club_id as string | null) ?? null,
    hosted: (row.hosted as string | null) ?? null,
    status: (row.status as string | null) ?? null,
  };
}

/** Child table of an event, managed by whoever manages the event. */
const eventChild = (actions: Action[]): Policy => ({
  actions,
  eventCol: "event_id",
  readCols: ["event_id"],
  read: managesRowEvent,
  write: managesRowEvent,
});

/** Fields of a live event a club can't change alone. */
const LIVE_LOCKED = [
  "name",
  "start_datetime",
  "end_datetime",
  "venue",
  "event_mode",
  "registration_fee",
  "event_type",
  "category",
  "organising_department_id",
  "participation",
  "team_min",
  "team_max",
  "max_participants",
  "eligible_years",
  "eligible_branches",
  "target_department_ids",
  "registration_opens_at",
  "registration_closes_at",
];

/** Same value, ignoring date formats, number strings and list order. */
function sameValue(a: unknown, b: unknown): boolean {
  const empty = (v: unknown) =>
    v === null ||
    v === undefined ||
    v === "" ||
    (Array.isArray(v) && v.length === 0);
  if (empty(a) && empty(b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    const norm = (l: unknown[]) => l.map(String).sort().join("|");
    return norm(a) === norm(b);
  }
  if (typeof a === "string" && typeof b === "string") {
    if (a === b) return true;
    const ta = Date.parse(a);
    const tb = Date.parse(b);
    // To the minute: the event form has no seconds.
    const minute = (t: number) => Math.floor(t / 60_000);
    if (/^\d{4}-\d{2}-\d{2}T/.test(a) && minute(ta) === minute(tb)) return true;
  }
  if (
    a !== null &&
    b !== null &&
    a !== "" &&
    b !== "" &&
    !Number.isNaN(Number(a)) &&
    Number(a) === Number(b)
  )
    return true;
  return a === b;
}

// ── Policies ───────────────────────────────────────────────────────────────

export const POLICIES: Record<string, Policy> = {
  events: {
    actions: ["select", "insert", "update", "delete"],
    readCols: ["id", "club_id", "hosted", "status"],
    read: (ctx, row) =>
      isStaff(ctx) ||
      (ctx.actor.role === "club" && row.club_id === ctx.actor.id),
    // While the admin reviews an event, its club can't change it.
    write: (ctx, row) =>
      managesEvent(ctx, eventAsFacts(row)) &&
      !(ctx.actor.role === "club" && row.status === "under_review"),
    // Clubs can withdraw drafts and events sent back to them; not events
    // that are live or with the admin. Staff: anything they manage.
    remove: (ctx, row) => {
      const ev = eventAsFacts(row);
      if (!managesEvent(ctx, ev)) return false;
      return (
        ctx.actor.role !== "club" ||
        row.status === "draft" ||
        row.status === "rejected"
      );
    },
    prepareInsert: (ctx, row) => {
      if (isAdmin(ctx)) return row;
      const next = without(row, ["publish_at", "id", ...WORKFLOW_KEYS]);
      if (ctx.actor.role === "faculty") {
        if (next.hosted !== "iic")
          throw new Denied("Faculty can add IIC events only");
        return next;
      }
      if (ctx.actor.role === "club") {
        next.club_id = ctx.actor.id;
        next.hosted = "self";
        // New club events start as drafts; "Submit for review" sends them on.
        next.status = "draft";
        return next;
      }
      throw new Denied("Students can't add events");
    },
    prepareUpdate: (ctx, values) => {
      if (isAdmin(ctx)) return values;
      const next = without(values, [
        "club_id",
        "hosted",
        "publish_at",
        "id",
        ...WORKFLOW_KEYS,
      ]);
      if ("status" in next) {
        // Clubs move events on with Submit for review (/api/events/[id]/submit).
        if (ctx.actor.role === "club") {
          throw new Denied(
            "Use Submit for review to send the event to the admin"
          );
        }
        if (!CLUB_STATUSES.has(String(next.status))) {
          throw new Denied("Only the admin can approve or reject events");
        }
      }
      return next;
    },
    // A live event's key facts are what students registered for: a club
    // can't change them without the admin sending the event back.
    checkUpdate: (ctx, before, values) => {
      if (
        before.status === "cancelled" &&
        "status" in values &&
        values.status !== "cancelled"
      )
        throw new Denied("A cancelled event can't be opened again");
      if (ctx.actor.role !== "club" || before.status !== "approved") return;
      const changed = LIVE_LOCKED.filter(
        (k) => k in values && !sameValue(before[k], values[k])
      );
      if (changed.length) {
        throw new Denied(
          "This event is approved and live. Ask the admin to send it back before changing its name, dates, venue, fee, category or eligibility."
        );
      }
    },
  },

  event_tickets: eventChild(["select", "insert", "update", "delete"]),
  event_forms: eventChild(["select", "insert", "update", "delete"]),
  event_coupons: eventChild(["select", "insert", "update", "delete"]),

  event_participants: {
    actions: ["select", "update"],
    eventCol: "event_id",
    readCols: ["event_id", "email"],
    // The event's managers, or the student who registered.
    read: (ctx, row) =>
      managesRowEvent(ctx, row) ||
      String(row.email ?? "").toLowerCase() === ctx.actor.email,
    write: managesRowEvent,
    prepareUpdate: (_ctx, values) => {
      const allowed = ["registration_status", "pass_type"];
      const extra = Object.keys(values).filter((k) => !allowed.includes(k));
      if (extra.length) throw new Denied(`Can't change ${extra.join(", ")}`);
      return values;
    },
  },

  after_event_reports: {
    actions: ["select", "insert", "update"],
    eventCol: "event_id",
    readCols: ["event_id", "submitted_by"],
    read: (ctx, row) =>
      managesRowEvent(ctx, row) || row.submitted_by === ctx.actor.id,
    write: (ctx, row) => managesRowEvent(ctx, row),
    prepareInsert: (ctx, row) => ({ ...row, submitted_by: ctx.actor.id }),
    prepareUpdate: (_ctx, values) => without(values, ["submitted_by", "id"]),
  },

  // A club's list of IIC activities it reports on. Only IIC events (or
  // the club's own) can be added, and only staff set the review fields.
  club_event_calendar: {
    actions: ["select", "insert", "update", "delete"],
    eventCol: "event_id",
    readCols: ["club_id", "event_id"],
    read: (ctx, row) => isStaff(ctx) || ownsClub(ctx, row.club_id),
    write: (ctx, row) => {
      if (isStaff(ctx)) return true;
      if (!ownsClub(ctx, row.club_id)) return false;
      const ev = ctx.events.get(String(row.event_id));
      return !!ev && (ev.hosted === "iic" || managesEvent(ctx, ev));
    },
    prepareInsert: (ctx, row) =>
      isStaff(ctx)
        ? row
        : without(row, ["report_status", "reviewer_comment", "id"]),
    prepareUpdate: (ctx, values) =>
      isStaff(ctx)
        ? values
        : without(values, ["report_status", "reviewer_comment", "club_id"]),
  },

  clubs: {
    // No upsert: owner_id is required on insert and clubs may not send it.
    actions: ["update"],
    read: () => false,
    write: (ctx, row) => ownsClub(ctx, row.id),
    prepareUpdate: (ctx, values) =>
      isAdmin(ctx)
        ? values
        : without(values, [
            "is_active",
            "owner_id",
            "id",
            // Set by the admin: who oversees the club and if it may work.
            "faculty_coordinator_id",
            "status",
            "status_reason",
            "status_changed_at",
          ]),
  },

  student_council: {
    actions: ["select", "insert", "update", "upsert", "delete"],
    readCols: ["club_id"],
    read: (ctx, row) => ownsClub(ctx, row.club_id),
    write: (ctx, row) => ownsClub(ctx, row.club_id),
  },
  faculty_council: {
    actions: ["select", "insert", "update", "upsert", "delete"],
    readCols: ["club_id"],
    read: (ctx, row) => ownsClub(ctx, row.club_id),
    write: (ctx, row) => ownsClub(ctx, row.club_id),
  },
};
