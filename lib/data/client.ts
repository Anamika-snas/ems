"use client";

/**
 * lib/data/client.ts
 *
 * `db` — a small stand-in for the Supabase browser client for private data
 * and all writes. Same chain style:
 *
 *   const { data, error } = await db.from("event_tickets")
 *     .select("*").eq("event_id", id).order("price");
 *
 * Each query is sent to /api/data, where the server checks who you are and
 * which rows you may touch (lib/data/policies.ts). Supports select, insert,
 * update, delete, upsert, eq, in, order, limit, single and maybeSingle.
 */

type Action = "select" | "insert" | "update" | "delete" | "upsert";
type Values = Record<string, unknown> | Record<string, unknown>[];

export type DbError = { message: string; status: number; code?: string };
export type DbResult<T> = { data: T | null; error: DbError | null };

type Request = {
  table: string;
  action: Action;
  columns?: string;
  filters: { op: "eq" | "in"; column: string; value: unknown }[];
  order: { column: string; ascending: boolean }[];
  limit?: number;
  values?: Values;
  onConflict?: string;
  returning?: string;
  single?: "single" | "maybeSingle";
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
class Query<T = any> implements PromiseLike<DbResult<T>> {
  constructor(private req: Request) {}

  private next(patch: Partial<Request>) {
    return new Query<T>({ ...this.req, ...patch });
  }

  /** After insert/update/upsert: return the saved rows. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  select<R = any>(columns = "*") {
    if (this.req.action === "select") {
      return new Query<R[]>({ ...this.req, columns });
    }
    return new Query<R[]>({ ...this.req, returning: columns });
  }
  eq(column: string, value: unknown) {
    return this.next({
      filters: [...this.req.filters, { op: "eq", column, value }],
    });
  }
  in(column: string, value: unknown[]) {
    return this.next({
      filters: [...this.req.filters, { op: "in", column, value }],
    });
  }
  order(column: string, opts: { ascending?: boolean } = {}) {
    return this.next({
      order: [...this.req.order, { column, ascending: opts.ascending ?? true }],
    });
  }
  limit(n: number) {
    return this.next({ limit: n });
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  single<R = any>() {
    return new Query<R>({ ...this.req, single: "single" });
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  maybeSingle<R = any>() {
    return new Query<R | null>({ ...this.req, single: "maybeSingle" });
  }

  then<A = DbResult<T>, B = never>(
    ok?: ((v: DbResult<T>) => A | PromiseLike<A>) | null,
    fail?: ((e: unknown) => B | PromiseLike<B>) | null
  ): PromiseLike<A | B> {
    return send<T>(this.req).then(ok, fail);
  }
}

/** Tables the public key may read (live rows only; see the lock migration). */
const PUBLIC_TABLES = new Set(["events", "event_tickets", "event_forms"]);

/**
 * Signed out (the click-through demo): read public tables with the public
 * key instead, so screens show live data. Writes still need a sign-in.
 */
async function publicRead<T>(req: Request): Promise<DbResult<T>> {
  const { supabase } = await import("@/lib/supabase/browserClient");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let q: any = supabase.from(req.table).select(req.columns ?? "*");
  for (const f of req.filters) {
    q =
      f.op === "eq"
        ? q.eq(f.column, f.value)
        : q.in(f.column, f.value as unknown[]);
  }
  for (const o of req.order) q = q.order(o.column, { ascending: o.ascending });
  if (req.limit) q = q.limit(req.limit);
  if (req.single === "single") q = q.single();
  if (req.single === "maybeSingle") q = q.maybeSingle();
  const { data, error } = await q;
  return error
    ? {
        data: null,
        error: { message: error.message, status: 400, code: error.code },
      }
    : { data: data as T, error: null };
}

async function send<T>(req: Request): Promise<DbResult<T>> {
  try {
    const res = await fetch("/api/data", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      body: JSON.stringify(req),
    });
    const body = await res.json().catch(() => ({}));
    if (
      res.status === 401 &&
      req.action === "select" &&
      PUBLIC_TABLES.has(req.table)
    ) {
      return publicRead<T>(req);
    }
    if (!res.ok) {
      return {
        data: null,
        error: {
          message: body?.error ?? `Request failed (${res.status})`,
          status: res.status,
          code: body?.code,
        },
      };
    }
    return { data: (body?.data ?? null) as T, error: null };
  } catch (e) {
    return {
      data: null,
      error: {
        message: e instanceof Error ? e.message : "Network error",
        status: 0,
      },
    };
  }
}

const start = (table: string, action: Action, extra: Partial<Request> = {}) =>
  new Query({ table, action, filters: [], order: [], ...extra });

export const db = {
  from(table: string) {
    return {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      select: <R = any>(columns = "*") =>
        start(table, "select", { columns }) as Query<R[]>,
      insert: (values: Values) => start(table, "insert", { values }),
      update: (values: Record<string, unknown>) =>
        start(table, "update", { values }),
      upsert: (values: Values, opts: { onConflict?: string } = {}) =>
        start(table, "upsert", { values, onConflict: opts.onConflict }),
      delete: () => start(table, "delete"),
    };
  },
};
