/**
 * lib/data/gateway.ts
 *
 * Runs one query sent by the browser (lib/data/client.ts) with the server
 * key, after the row rules in policies.ts allow it:
 *
 *   select  rows the caller may not read are left out (like RLS)
 *   insert  every new row must pass; owner fields are forced
 *   upsert  new rows and any rows they would overwrite must pass
 *   update  the matched rows must pass before and after the change
 *   delete  the matched rows must pass
 *
 * Only eq / in filters, order and limit are accepted.
 */

import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Actor } from "@/lib/auth/actor";
import {
  Denied,
  POLICIES,
  type Ctx,
  type EventFacts,
  type Policy,
  type Row,
} from "@/lib/data/policies";
import { PAGE_ROWS, readAll } from "@/lib/supabase/read-all";
import {
  eventPairProblem,
  eventValuesProblem,
} from "@/lib/events/event-values";

const ident = z.string().regex(/^[a-z_][a-z0-9_]*$/, "Bad column name");

export const dataRequestSchema = z.strictObject({
  table: ident,
  action: z.enum(["select", "insert", "update", "delete", "upsert"]),
  columns: z
    .string()
    .max(2000)
    .regex(/^[\w\s,*().:!]*$/, "Bad column list")
    .optional(),
  filters: z
    .array(
      z.strictObject({
        op: z.enum(["eq", "in"]),
        column: ident,
        value: z.unknown(),
      })
    )
    .max(10)
    .default([]),
  order: z
    .array(
      z.strictObject({ column: ident, ascending: z.boolean().default(true) })
    )
    .max(3)
    .default([]),
  limit: z.number().int().min(1).max(5000).optional(),
  values: z
    .union([
      z.record(z.string(), z.unknown()),
      z.array(z.record(z.string(), z.unknown())).max(500),
    ])
    .optional(),
  onConflict: z
    .string()
    .regex(/^[a-z_,]+$/)
    .optional(),
  /** Columns to return after a write; omitted = return nothing. */
  returning: z
    .string()
    .max(500)
    .regex(/^[\w\s,*().:!]*$/)
    .optional(),
  single: z.enum(["single", "maybeSingle"]).optional(),
});

export type DataRequest = z.infer<typeof dataRequestSchema>;

export type DataResult =
  | { status: 200; data: unknown }
  | { status: 400 | 403 | 404 | 500; error: string; code?: string };

/** A database error, keeping its Postgres / PostgREST code. */
class DbFailure extends Error {
  constructor(
    message: string,
    public code?: string
  ) {
    super(message);
  }
}
const fail = (e: { message: string; code?: string }) =>
  new DbFailure(e.message, e.code);

const denied = (error: string): DataResult => ({ status: 403, error });

/** Adds the columns a rule needs to a select list, unless "*" covers them. */
export function withColumns(
  columns: string | undefined,
  needed: string[] = []
) {
  const cols = (columns ?? "*").trim() || "*";
  // Top-level names only; embedded selects like clubs(name) are skipped.
  let depth = 0;
  let cur = "";
  const top: string[] = [];
  for (const ch of cols) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) {
      top.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  top.push(cur.trim());
  if (top.includes("*")) return cols;
  const names = new Set(top.map((t) => t.split(":").pop()!.trim()));
  const missing = needed.filter((n) => !names.has(n));
  return missing.length ? `${cols}, ${missing.join(", ")}` : cols;
}

/**
 * Nested reads (PostgREST embeds) run with the service key and the row
 * rules only see the top-level row, so only these embeds are allowed, one
 * level deep, with plain columns. Anything else is refused.
 */
const EMBEDS: Record<string, Record<string, Set<string> | "*">> = {
  events: {
    clubs: new Set(["id", "name", "owner_id", "avatar_url", "email", "about"]),
  },
  // A club's own calendar rows; the rule only lets IIC events in.
  club_event_calendar: { events: "*" },
};
const COLUMN = /^[a-z_][a-z0-9_]*$/;

/** Null when the column list is safe for this table, else the reason. */
export function columnsProblem(table: string, cols: string | undefined) {
  if (!cols || !cols.trim()) return null;
  if (/[!:]/.test(cols)) return "Aliases and join hints aren't allowed";
  let depth = 0;
  let cur = "";
  const parts: string[] = [];
  for (const ch of cols) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (depth < 0 || depth > 1) return "Only one level of nesting is allowed";
    if (ch === "," && depth === 0) {
      parts.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  if (depth !== 0) return "Unbalanced brackets";
  parts.push(cur.trim());
  for (const part of parts) {
    if (!part || part === "*" || COLUMN.test(part)) continue;
    const m = /^([a-z_][a-z0-9_]*)\s*\(([^()]*)\)$/.exec(part);
    if (!m) return `Bad column "${part}"`;
    const allowed = EMBEDS[table]?.[m[1]];
    if (!allowed) return `Can't read ${m[1]} from ${table}`;
    for (const c of m[2].split(",").map((x) => x.trim())) {
      if (allowed === "*" ? c !== "*" && !COLUMN.test(c) : !allowed.has(c)) {
        return `Can't read ${m[1]}.${c}`;
      }
    }
  }
  return null;
}

type Db = SupabaseClient;
// The query builder types change with every call; one loose alias is enough.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Query = any;

function applyFilters(q: Query, req: DataRequest) {
  for (const f of req.filters) {
    if (f.op === "eq") q = q.eq(f.column, f.value);
    else {
      if (!Array.isArray(f.value))
        throw new Denied(`"in" needs a list for ${f.column}`);
      q = q.in(f.column, f.value);
    }
  }
  return q;
}

/** Loads the events rows refer to, so rules can check ownership. */
async function loadEvents(db: Db, ctx: Ctx, policy: Policy, rows: Row[]) {
  const col = policy.eventCol;
  if (!col) return;
  const ids = [
    ...new Set(
      rows.map((r) => r[col]).filter((v): v is string => typeof v === "string")
    ),
  ].filter((id) => !ctx.events.has(id));
  for (let i = 0; i < ids.length; i += 150) {
    const { data, error } = await db
      .from("events")
      .select("id, club_id, hosted, status")
      .in("id", ids.slice(i, i + 150));
    if (error) throw new Error(`events lookup: ${error.message}`);
    for (const e of (data ?? []) as EventFacts[]) ctx.events.set(e.id, e);
  }
}

/**
 * Runs a read. A reply holds at most 1000 rows, so longer lists (a big
 * event's registrations) are read page by page.
 */
async function readRows(q: Query, req: DataRequest): Promise<Row[]> {
  if (req.single || (req.limit && req.limit <= PAGE_ROWS)) {
    const { data, error } = await (req.limit ? q.limit(req.limit) : q);
    if (error) throw fail(error);
    return (data ?? []) as Row[];
  }
  // Rows that tie on the caller's order still need a fixed place.
  if (!req.order.some((o) => o.column === "id")) q = q.order("id");
  const { data, error } = await readAll<Row>((from, to) => q.range(from, to));
  if (error) throw fail(error);
  return req.limit ? data.slice(0, req.limit) : data;
}

/** Limits the forms also have, for callers that skip the forms. */
function valuesProblem(table: string, values: DataRequest["values"]) {
  if (table !== "events" || !values) return null;
  for (const row of [values].flat()) {
    const problem = eventValuesProblem(row);
    if (problem) return problem;
  }
  return null;
}

function shape(rows: Row[], single: DataRequest["single"]): DataResult {
  if (!single) return { status: 200, data: rows };
  if (rows.length > 1)
    return { status: 400, error: "More than one row matched" };
  if (!rows.length) {
    return single === "single"
      ? { status: 404, error: "No row found" }
      : { status: 200, data: null };
  }
  return { status: 200, data: rows[0] };
}

export async function runDataRequest(
  db: Db,
  actor: Actor,
  req: DataRequest
): Promise<DataResult> {
  const policy = POLICIES[req.table];
  if (!policy) return denied(`Table ${req.table} is not open to the browser`);
  if (!policy.actions.includes(req.action)) {
    return denied(`Can't ${req.action} ${req.table}`);
  }
  const colProblem =
    columnsProblem(req.table, req.columns) ??
    columnsProblem(req.table, req.returning);
  if (colProblem) return denied(colProblem);
  const badValue = valuesProblem(req.table, req.values);
  if (badValue) return { status: 400, error: badValue };
  const ctx: Ctx = { actor, events: new Map() };

  try {
    // ── select ────────────────────────────────────────────────────────────
    if (req.action === "select") {
      let q: Query = db
        .from(req.table)
        .select(withColumns(req.columns, policy.readCols));
      q = applyFilters(q, req);
      // Lists leave out archived events; one asked for by id still opens.
      if (req.table === "events" && !req.filters.some((f) => f.column === "id"))
        q = q.is("archived_at", null);
      for (const o of req.order)
        q = q.order(o.column, { ascending: o.ascending });
      const rows = await readRows(q, req);
      await loadEvents(db, ctx, policy, rows);
      return shape(
        rows.filter((r) => policy.read(ctx, r)),
        req.single
      );
    }

    // ── insert / upsert ──────────────────────────────────────────────────
    if (req.action === "insert" || req.action === "upsert") {
      if (!req.values) return { status: 400, error: "Nothing to save" };
      const input = Array.isArray(req.values) ? req.values : [req.values];
      const rows = input.map((r) =>
        policy.prepareInsert ? policy.prepareInsert(ctx, r) : r
      );

      // Rows an upsert would overwrite must be the caller's too.
      let existing: Row[] = [];
      if (req.action === "upsert") {
        const key = (req.onConflict ?? "id").split(",")[0];
        const keys = rows
          .map((r) => r[key])
          .filter((v) => v !== undefined && v !== null);
        if (keys.length) {
          const { data, error } = await db
            .from(req.table)
            .select("*")
            .in(key, keys);
          if (error) throw fail(error);
          existing = (data ?? []) as Row[];
        }
      }
      await loadEvents(db, ctx, policy, [...rows, ...existing]);
      if (![...rows, ...existing].every((r) => policy.write(ctx, r))) {
        return denied("You can't change these rows");
      }

      let q: Query =
        req.action === "upsert"
          ? db
              .from(req.table)
              .upsert(
                rows,
                req.onConflict ? { onConflict: req.onConflict } : undefined
              )
          : db.from(req.table).insert(rows);
      if (req.returning !== undefined) q = q.select(req.returning || "*");
      const { data, error } = await q;
      if (error) throw fail(error);
      return req.returning !== undefined
        ? shape((data ?? []) as Row[], req.single)
        : { status: 200, data: null };
    }

    // ── update / delete: find the rows first, check, then change by id ──
    if (!req.filters.length)
      return { status: 400, error: "A filter is required" };
    const { data: found, error: findErr } = await applyFilters(
      db.from(req.table).select("*"),
      req
    );
    if (findErr) throw fail(findErr);
    const targets = (found ?? []) as Row[];
    await loadEvents(db, ctx, policy, targets);

    if (req.action === "delete") {
      const rule = policy.remove ?? policy.write;
      if (!targets.every((r) => rule(ctx, r)))
        return denied("You can't delete these rows");
      if (targets.length) {
        const { error } = await db
          .from(req.table)
          .delete()
          .in(
            "id",
            targets.map((r) => r.id)
          );
        if (error) throw fail(error);
      }
      return { status: 200, data: null };
    }

    // update
    if (!req.values || Array.isArray(req.values)) {
      return { status: 400, error: "Update needs one set of values" };
    }
    const values = policy.prepareUpdate
      ? policy.prepareUpdate(ctx, req.values)
      : req.values;
    if (policy.checkUpdate) {
      for (const r of targets) policy.checkUpdate(ctx, r, values);
    }
    const after = targets.map((r) => ({ ...r, ...values }));
    // One changed date or team size is checked against the stored other one.
    if (req.table === "events")
      for (const r of after) {
        const pair = eventPairProblem(r, values);
        if (pair) return { status: 400, error: pair };
      }
    await loadEvents(db, ctx, policy, after);
    if (![...targets, ...after].every((r) => policy.write(ctx, r))) {
      return denied("You can't change these rows");
    }
    if (!targets.length) {
      return req.returning !== undefined
        ? shape([], req.single)
        : { status: 200, data: null };
    }
    let q: Query = db
      .from(req.table)
      .update(values)
      .in(
        "id",
        targets.map((r) => r.id)
      );
    if (req.returning !== undefined) q = q.select(req.returning || "*");
    const { data, error } = await q;
    if (error) throw fail(error);
    return req.returning !== undefined
      ? shape((data ?? []) as Row[], req.single)
      : { status: 200, data: null };
  } catch (e) {
    if (e instanceof Denied) return denied(e.message);
    if (e instanceof DbFailure)
      return { status: 500, error: e.message, code: e.code };
    return {
      status: 500,
      error: e instanceof Error ? e.message : "Database error",
    };
  }
}
