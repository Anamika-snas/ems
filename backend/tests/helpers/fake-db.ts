/**
 * tests/helpers/fake-db.ts
 *
 * A small in-memory stand-in for supabaseAdmin, so route tests can run a
 * whole flow (apply → accept → member → notification) and check what was
 * stored. Covers the query features the student portal routes use, with
 * unique keys. It is not Postgres: check constraints, RLS and the SQL
 * functions are not modelled, so rpc() is supplied by each test.
 */

type Row = Record<string, unknown>;
type Filter = (r: Row) => boolean;
type Unique = { cols: string[]; when?: Filter };

export const db: Record<string, Row[]> = {};
export const rpcs: Record<string, (args: Row) => unknown> = {};

const open: Filter = (r) =>
  r.status === "submitted" || r.status === "under_review";
const UNIQUE: Record<string, Unique[]> = {
  notifications: [{ cols: ["user_id", "dedupe_key"] }],
  club_follows: [{ cols: ["club_id", "user_id"] }],
  club_members: [{ cols: ["club_id", "user_id"] }],
  club_applications: [{ cols: ["club_id", "user_id"], when: open }],
  team_invites: [
    { cols: ["team_id", "invitee_id"], when: (r) => r.status === "pending" },
  ],
  event_feedback: [{ cols: ["event_id", "user_id"] }],
  event_volunteers: [{ cols: ["event_id", "roll_no"] }],
  event_attendance: [{ cols: ["event_id", "participant_id"] }],
};
const DEFAULTS: Record<string, Row> = {
  announcements: { is_active: true },
  notifications: { read_at: null },
  club_applications: { status: "submitted" },
  club_members: { role: "member" },
  team_invites: { status: "pending" },
  event_suggestions: { status: "submitted" },
};
/** Foreign key column for embeds like clubs(name). */
const FK: Record<string, string> = {
  clubs: "club_id",
  events: "event_id",
  event_teams: "team_id",
  users: "user_id",
};

let n = 0;
/** Deterministic, valid v4 uuid. */
export const uid = (i: number) =>
  `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`;

export function reset(seed: Record<string, Row[]>) {
  for (const k of Object.keys(db)) delete db[k];
  for (const k of Object.keys(rpcs)) delete rpcs[k];
  for (const [k, v] of Object.entries(seed)) db[k] = v.map((r) => ({ ...r }));
  n = 1000;
}

const cmp = (a: unknown, b: unknown) => {
  const t = (v: unknown) =>
    typeof v === "string" && /^\d{4}-\d\d-\d\dT/.test(v) ? Date.parse(v) : v;
  const [x, y] = [t(a), t(b)];
  if (x == null || y == null) return x == null ? (y == null ? 0 : -1) : 1;
  return x < y ? -1 : x > y ? 1 : 0;
};
const like = (v: unknown, p: string) =>
  String(v ?? "").toLowerCase() === p.toLowerCase();

/** "a.is.null,b.lte.2026-…,email.ilike.\"x\"" */
function orFilter(text: string): Filter {
  const parts = text.split(",").map((p): Filter => {
    const [col, op, ...rest] = p.split(".");
    const v = rest.join(".").replace(/^"|"$/g, "");
    if (op === "is") return (r) => r[col] == null;
    if (op === "eq") return (r) => r[col] === v;
    if (op === "ilike") return (r) => like(r[col], v);
    if (op === "lte") return (r) => r[col] != null && cmp(r[col], v) <= 0;
    throw new Error(`fake-db: or() operator ${op}`);
  });
  return (r) => parts.some((f) => f(r));
}

function embed(row: Row, columns: string) {
  const out = { ...row };
  for (const m of columns.matchAll(/(\w+)(?:!(\w+))?\s*\(/g)) {
    const id = row[m[2] ?? FK[m[1]]];
    out[m[1]] = (db[m[1]] ?? []).find((x) => x.id === id) ?? null;
  }
  return out;
}

class Query {
  private filters: Filter[] = [];
  private sorts: [string, boolean][] = [];
  private max = Infinity;
  private span: [number, number] | null = null;
  private cols = "*";
  private head = false;
  private one: "single" | "maybe" | null = null;
  private action: "select" | "insert" | "upsert" | "update" | "delete" =
    "select";
  private values: Row[] = [];
  private conflict: string[] = [];
  private ignore = false;

  constructor(private table: string) {}
  private where(f: Filter) {
    this.filters.push(f);
    return this;
  }
  select(cols = "*", o: { head?: boolean } = {}) {
    this.cols = cols;
    this.head = !!o.head;
    return this;
  }
  insert(v: Row | Row[]) {
    this.action = "insert";
    this.values = [v].flat();
    return this;
  }
  upsert(
    v: Row | Row[],
    o: { onConflict?: string; ignoreDuplicates?: boolean } = {}
  ) {
    this.action = "upsert";
    this.values = [v].flat();
    this.conflict = (o.onConflict ?? "id").split(",");
    this.ignore = !!o.ignoreDuplicates;
    return this;
  }
  update(v: Row) {
    this.action = "update";
    this.values = [v];
    return this;
  }
  delete() {
    this.action = "delete";
    return this;
  }
  eq(c: string, v: unknown) {
    return this.where((r) => r[c] === v);
  }
  neq(c: string, v: unknown) {
    return this.where((r) => r[c] != null && r[c] !== v);
  }
  in(c: string, v: unknown[]) {
    return this.where((r) => v.includes(r[c]));
  }
  /** Only .not(column, "in", "(a,b)"). */
  not(c: string, op: string, v: string) {
    if (op !== "in") throw new Error(`fake-db: not() operator ${op}`);
    const list = v.slice(1, -1).split(",");
    return this.where((r) => r[c] != null && !list.includes(String(r[c])));
  }
  is(c: string, v: null) {
    return this.where((r) => (r[c] ?? null) === v);
  }
  ilike(c: string, v: string) {
    return this.where((r) => like(r[c], v));
  }
  gt(c: string, v: unknown) {
    return this.where((r) => r[c] != null && cmp(r[c], v) > 0);
  }
  lt(c: string, v: unknown) {
    return this.where((r) => r[c] != null && cmp(r[c], v) < 0);
  }
  lte(c: string, v: unknown) {
    return this.where((r) => r[c] != null && cmp(r[c], v) <= 0);
  }
  contains(c: string, v: unknown[]) {
    return this.where((r) => v.every((x) => (r[c] as unknown[])?.includes(x)));
  }
  or(text: string) {
    return this.where(orFilter(text));
  }
  order(c: string, o: { ascending?: boolean } = {}) {
    this.sorts.push([c, o.ascending !== false]);
    return this;
  }
  limit(k: number) {
    this.max = k;
    return this;
  }
  range(a: number, b: number) {
    this.span = [a, b];
    return this;
  }
  single() {
    this.one = "single";
    return this;
  }
  maybeSingle() {
    this.one = "maybe";
    return this;
  }

  private clash(row: Row) {
    return (UNIQUE[this.table] ?? []).some(
      ({ cols, when = () => true }) =>
        when(row) &&
        (db[this.table] ?? []).some(
          (r) =>
            r !== row &&
            when(r) &&
            cols.every((c) => r[c] != null && r[c] === row[c])
        )
    );
  }
  private add(v: Row) {
    const row: Row = {
      id: uid(++n),
      created_at: new Date().toISOString(),
      ...DEFAULTS[this.table],
      ...v,
    };
    if (this.clash(row)) return null;
    (db[this.table] ??= []).push(row);
    return row;
  }

  private run() {
    const all = (db[this.table] ??= []);
    const dup = {
      data: null,
      count: null,
      error: { code: "23505", message: "duplicate key value" },
    };
    let rows: Row[];
    if (this.action === "insert" || this.action === "upsert") {
      rows = [];
      for (const v of this.values) {
        const old =
          this.action === "upsert"
            ? all.find((r) => this.conflict.every((c) => r[c] === v[c]))
            : undefined;
        if (old) {
          if (!this.ignore) rows.push(Object.assign(old, v));
          continue;
        }
        const row = this.add(v);
        if (!row) return dup;
        rows.push(row);
      }
    } else {
      rows = all.filter((r) => this.filters.every((f) => f(r)));
      if (this.action === "update")
        for (const r of rows) Object.assign(r, this.values[0]);
      if (this.action === "delete")
        db[this.table] = all.filter((r) => !rows.includes(r));
    }
    const count = rows.length;
    for (const [c, asc] of [...this.sorts].reverse())
      rows = [...rows].sort((a, b) => (asc ? 1 : -1) * cmp(a[c], b[c]));
    if (this.span) rows = rows.slice(this.span[0], this.span[1] + 1);
    // Like the real API: never more than 1000 rows in one reply.
    if (this.action === "select") rows = rows.slice(0, 1000);
    rows = rows.slice(0, this.max).map((r) => embed(r, this.cols));
    if (this.head) return { data: null, count, error: null };
    if (this.one) {
      if (this.one === "single" && rows.length !== 1)
        return {
          data: null,
          count,
          error: { code: "PGRST116", message: "not one row" },
        };
      return { data: rows[0] ?? null, count, error: null };
    }
    return { data: rows, count, error: null };
  }
  then<T>(ok: (v: unknown) => T, bad?: (e: unknown) => T) {
    return Promise.resolve()
      .then(() => this.run())
      .then(ok, bad);
  }
}

export const supabaseAdmin = {
  from: (table: string) => new Query(table),
  rpc: async (name: string, args: Row) => {
    if (!rpcs[name]) throw new Error(`fake-db: no rpc ${name}`);
    try {
      return { data: rpcs[name](args), error: null };
    } catch (e) {
      return { data: null, error: { message: (e as Error).message } };
    }
  },
};
