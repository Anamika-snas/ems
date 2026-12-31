/**
 * @vitest-environment node
 *
 * tests/data-gateway.test.ts
 *
 * Row rules for /api/data: each role only reads and changes its own rows.
 * Runs the real gateway against a small in-memory stand-in for Supabase.
 */

import { describe, it, expect, beforeEach } from "vitest";
import {
  runDataRequest,
  withColumns,
  dataRequestSchema,
} from "@/lib/data/gateway";
import type { Actor } from "@/lib/auth/actor";

type Row = Record<string, unknown>;
let tables: Record<string, Row[]>;
let seq = 0;

/** Just enough of the Supabase query builder for the gateway. */
function fakeDb() {
  const from = (table: string) => {
    const rows = () => (tables[table] ??= []);
    let action: "select" | "insert" | "upsert" | "update" | "delete" = "select";
    let payload: Row[] = [];
    let patch: Row = {};
    const filters: ((r: Row) => boolean)[] = [];
    let returning = false;
    let limitN: number | undefined;
    let span: [number, number] | undefined;
    const q = {
      select() {
        if (action !== "select") returning = true;
        return q;
      },
      insert(v: Row[]) {
        action = "insert";
        payload = v;
        return q;
      },
      upsert(v: Row[]) {
        action = "upsert";
        payload = v;
        return q;
      },
      update(v: Row) {
        action = "update";
        patch = v;
        return q;
      },
      delete() {
        action = "delete";
        return q;
      },
      eq(c: string, v: unknown) {
        filters.push((r) => r[c] === v);
        return q;
      },
      in(c: string, v: unknown[]) {
        filters.push((r) => v.includes(r[c]));
        return q;
      },
      is(c: string, v: null) {
        filters.push((r) => (r[c] ?? null) === v);
        return q;
      },
      order() {
        return q;
      },
      limit(n: number) {
        limitN = n;
        return q;
      },
      range(a: number, b: number) {
        span = [a, b];
        return q;
      },
      then(ok: (v: { data: Row[] | null; error: null }) => unknown) {
        const match = (r: Row) => filters.every((f) => f(r));
        let data: Row[] = [];
        if (action === "select") {
          data = rows().filter(match);
          if (span) data = data.slice(span[0], span[1] + 1);
          // Like the real API: never more than 1000 rows in one reply.
          data = data.slice(0, Math.min(limitN ?? 1000, 1000));
        }
        if (action === "insert") {
          data = payload.map((r) => ({ id: `n${++seq}`, ...r }));
          rows().push(...data);
        }
        if (action === "upsert") {
          data = payload.map((r) => {
            const old = rows().find((x) => x.id === r.id);
            if (old) return Object.assign(old, r);
            const fresh = { id: `n${++seq}`, ...r };
            rows().push(fresh);
            return fresh;
          });
        }
        if (action === "update") {
          data = rows().filter(match);
          data.forEach((r) => Object.assign(r, patch));
        }
        if (action === "delete") {
          data = rows().filter(match);
          tables[table] = rows().filter((r) => !match(r));
        }
        return Promise.resolve({
          data: returning || action === "select" ? data : null,
          error: null,
        }).then(ok);
      },
    };
    return q;
  };
  return { from } as never;
}

const admin: Actor = {
  id: "admin1",
  email: "admin@mlrit.ac.in",
  role: "admin",
};
const clubA: Actor = { id: "clubA", email: "a@club.in", role: "club" };
const clubB: Actor = { id: "clubB", email: "b@club.in", role: "club" };
const faculty: Actor = { id: "fac1", email: "f@mlrit.ac.in", role: "faculty" };
const student: Actor = {
  id: "stu1",
  email: "24r21a0501@mlrit.ac.in",
  role: "student",
};

const run = (actor: Actor, req: Record<string, unknown>) =>
  runDataRequest(fakeDb(), actor, dataRequestSchema.parse(req));

beforeEach(() => {
  seq = 0;
  tables = {
    events: [
      {
        id: "eA",
        club_id: "clubA",
        hosted: "self",
        status: "approved",
        name: "A live",
      },
      {
        id: "eA2",
        club_id: "clubA",
        hosted: "self",
        status: "pending_approval",
        name: "A pending",
      },
      {
        id: "eB",
        club_id: "clubB",
        hosted: "self",
        status: "approved",
        name: "B live",
      },
      {
        id: "eI",
        club_id: null,
        hosted: "iic",
        status: "draft",
        name: "IIC plan",
      },
    ],
    event_participants: [
      {
        id: "p1",
        event_id: "eA",
        email: "24r21a0501@mlrit.ac.in",
        registration_status: "pending",
      },
      {
        id: "p2",
        event_id: "eB",
        email: "other@mlrit.ac.in",
        registration_status: "pending",
      },
    ],
    event_coupons: [{ id: "c1", event_id: "eB", code: "SECRET" }],
    student_council: [{ id: "s1", club_id: "clubB", name: "B lead" }],
  };
});

describe("select", () => {
  it("clubs see only their own events; staff see all", async () => {
    const a = await run(clubA, { table: "events", action: "select" });
    expect((a as { data: Row[] }).data.map((r) => r.id)).toEqual(["eA", "eA2"]);
    const f = await run(faculty, { table: "events", action: "select" });
    expect((f as { data: Row[] }).data).toHaveLength(4);
    const s = await run(student, { table: "events", action: "select" });
    expect((s as { data: Row[] }).data).toEqual([]);
  });

  it("lists leave out archived events; one asked for by id still opens", async () => {
    tables.events.find((e) => e.id === "eA2")!.archived_at = "2026-12-30";
    const list = await run(clubA, { table: "events", action: "select" });
    expect((list as { data: Row[] }).data.map((r) => r.id)).toEqual(["eA"]);
    const one = await run(clubA, {
      table: "events",
      action: "select",
      filters: [{ column: "id", op: "eq", value: "eA2" }],
    });
    expect((one as { data: Row[] }).data.map((r) => r.id)).toEqual(["eA2"]);
  });

  it("registrations: event's club, or the student's own", async () => {
    const a = await run(clubA, {
      table: "event_participants",
      action: "select",
    });
    expect((a as { data: Row[] }).data.map((r) => r.id)).toEqual(["p1"]);
    const s = await run(student, {
      table: "event_participants",
      action: "select",
    });
    expect((s as { data: Row[] }).data.map((r) => r.id)).toEqual(["p1"]);
  });

  it("other clubs' coupons stay hidden", async () => {
    const r = await run(clubA, {
      table: "event_coupons",
      action: "select",
      filters: [{ op: "eq", column: "event_id", value: "eB" }],
    });
    expect(r).toEqual({ status: 200, data: [] });
  });

  it("refuses tables that are not open", async () => {
    const r = await run(admin, { table: "users", action: "select" });
    expect(r.status).toBe(403);
  });
});

describe("long lists and names", () => {
  it("reads past the 1000-row cap", async () => {
    tables.event_participants = Array.from({ length: 2345 }, (_, i) => ({
      id: `p${i}`,
      event_id: "eA",
      email: `s${i}@mlrit.ac.in`,
    }));
    const all = await run(clubA, {
      table: "event_participants",
      action: "select",
      filters: [{ op: "eq", column: "event_id", value: "eA" }],
    });
    expect(all.status === 200 && (all.data as Row[]).length).toBe(2345);
    const some = await run(clubA, {
      table: "event_participants",
      action: "select",
      limit: 1500,
    });
    expect(some.status === 200 && (some.data as Row[]).length).toBe(1500);
  });

  it("limits the length of an event name on create and edit", async () => {
    const name = "x".repeat(5000);
    for (const actor of [admin, clubA]) {
      expect(
        (
          await run(actor, {
            table: "events",
            action: "insert",
            values: { name },
          })
        ).status
      ).toBe(400);
      expect(
        (
          await run(actor, {
            table: "events",
            action: "update",
            values: { name },
            filters: [{ op: "eq", column: "id", value: "eA2" }],
          })
        ).status
      ).toBe(400);
    }
    expect(tables.events.some((e) => e.name === name)).toBe(false);
  });
});

describe("events writes", () => {
  it("club insert is forced to its own club and draft", async () => {
    const r = await run(clubA, {
      table: "events",
      action: "insert",
      values: {
        name: "New",
        club_id: "clubB",
        status: "approved",
        publish_at: "2026-01-01",
      },
      returning: "*",
      single: "single",
    });
    expect(r.status).toBe(200);
    expect((r as { data: Row }).data).toMatchObject({
      club_id: "clubA",
      status: "draft",
      hosted: "self",
    });
    expect((r as { data: Row }).data.publish_at).toBeUndefined();
  });

  it("club can't approve, or edit another club's event", async () => {
    expect(
      (
        await run(clubA, {
          table: "events",
          action: "update",
          values: { status: "approved" },
          filters: [{ op: "eq", column: "id", value: "eA2" }],
        })
      ).status
    ).toBe(403);
    expect(
      (
        await run(clubA, {
          table: "events",
          action: "update",
          values: { name: "hacked" },
          filters: [{ op: "eq", column: "id", value: "eB" }],
        })
      ).status
    ).toBe(403);
    expect(tables.events.find((e) => e.id === "eB")!.name).toBe("B live");
  });

  it("club edits its own event; can't move it to another club", async () => {
    tables.events.find((e) => e.id === "eA2")!.status = "draft";
    const ok = await run(clubA, {
      table: "events",
      action: "update",
      values: { name: "Renamed", club_id: "clubB" },
      filters: [{ op: "eq", column: "id", value: "eA2" }],
    });
    expect(ok.status).toBe(200);
    expect(tables.events.find((e) => e.id === "eA2")).toMatchObject({
      name: "Renamed",
      club_id: "clubA",
    });
  });

  it("live events: key facts locked for the club, the rest editable", async () => {
    const locked = await run(clubA, {
      table: "events",
      action: "update",
      values: { name: "Renamed", description: "x" },
      filters: [{ op: "eq", column: "id", value: "eA" }],
    });
    expect(locked.status).toBe(403);
    const same = await run(clubA, {
      table: "events",
      action: "update",
      values: { name: "A live", description: "better words" },
      filters: [{ op: "eq", column: "id", value: "eA" }],
    });
    expect(same.status).toBe(200);
  });

  it("club deletes drafts, not events with the admin or live", async () => {
    expect(
      (
        await run(clubA, {
          table: "events",
          action: "delete",
          filters: [{ op: "eq", column: "id", value: "eA2" }],
        })
      ).status
    ).toBe(403);
    tables.events.find((e) => e.id === "eA2")!.status = "draft";
    expect(
      (
        await run(clubA, {
          table: "events",
          action: "delete",
          filters: [{ op: "eq", column: "id", value: "eA" }],
        })
      ).status
    ).toBe(403);
    expect(
      (
        await run(clubA, {
          table: "events",
          action: "delete",
          filters: [{ op: "eq", column: "id", value: "eA2" }],
        })
      ).status
    ).toBe(200);
    expect(tables.events.map((e) => e.id)).not.toContain("eA2");
  });

  it("faculty manage IIC events only", async () => {
    expect(
      (
        await run(faculty, {
          table: "events",
          action: "insert",
          values: { name: "Club thing", hosted: "self" },
        })
      ).status
    ).toBe(403);
    expect(
      (
        await run(faculty, {
          table: "events",
          action: "delete",
          filters: [{ op: "eq", column: "id", value: "eI" }],
        })
      ).status
    ).toBe(200);
  });

  it("update and delete need a filter", async () => {
    const r = await run(admin, { table: "events", action: "delete" });
    expect(r.status).toBe(400);
  });
});

describe("workflow fields", () => {
  it("clubs can't set status or review fields", async () => {
    const r = await run(clubA, {
      table: "events",
      action: "update",
      values: { status: "pending_approval" },
      filters: [{ op: "eq", column: "id", value: "eA2" }],
    });
    expect(r.status).toBe(403);
    await run(clubA, {
      table: "events",
      action: "update",
      values: { name: "ok", results_status: "published", archived_at: "x" },
      filters: [{ op: "eq", column: "id", value: "eA2" }],
    });
    const row = tables.events.find((e) => e.id === "eA2")!;
    expect(row.name).toBe("ok");
    expect(row.results_status).toBeUndefined();
    expect(row.archived_at).toBeUndefined();
  });

  it("clubs can't edit while the admin reviews", async () => {
    tables.events.find((e) => e.id === "eA2")!.status = "under_review";
    const r = await run(clubA, {
      table: "events",
      action: "update",
      values: { name: "sneaky" },
      filters: [{ op: "eq", column: "id", value: "eA2" }],
    });
    expect(r.status).toBe(403);
  });
});

describe("child rows", () => {
  it("club can't add tickets to another club's event", async () => {
    const r = await run(clubA, {
      table: "event_tickets",
      action: "insert",
      values: { event_id: "eB", name: "Free" },
    });
    expect(r.status).toBe(403);
    expect(tables.event_tickets ?? []).toEqual([]);
  });

  it("registration updates: own events, status fields only", async () => {
    expect(
      (
        await run(clubA, {
          table: "event_participants",
          action: "update",
          values: { registration_status: "approved" },
          filters: [{ op: "in", column: "id", value: ["p1", "p2"] }],
        })
      ).status
    ).toBe(403);
    expect(
      (
        await run(clubA, {
          table: "event_participants",
          action: "update",
          values: { email: "x@y.z" },
          filters: [{ op: "eq", column: "id", value: "p1" }],
        })
      ).status
    ).toBe(403);
    expect(
      (
        await run(clubA, {
          table: "event_participants",
          action: "update",
          values: { registration_status: "approved" },
          filters: [{ op: "eq", column: "id", value: "p1" }],
        })
      ).status
    ).toBe(200);
    expect(tables.event_participants[0].registration_status).toBe("approved");
  });

  it("students can't change registrations", async () => {
    const r = await run(student, {
      table: "event_participants",
      action: "update",
      values: { registration_status: "approved" },
      filters: [{ op: "eq", column: "id", value: "p1" }],
    });
    expect(r.status).toBe(403);
  });

  it("council upsert can't take over another club's row", async () => {
    const r = await run(clubA, {
      table: "student_council",
      action: "upsert",
      values: { id: "s1", club_id: "clubA", name: "mine now" },
    });
    expect(r.status).toBe(403);
    expect(tables.student_council[0].name).toBe("B lead");
  });

  it("club profile: own row only, no self-unblock", async () => {
    const save = (actor: Actor) =>
      run(actor, {
        table: "clubs",
        action: "update",
        values: { name: "New", about: "Hi", is_active: true, owner_id: "z" },
        filters: [{ op: "eq", column: "id", value: "clubA" }],
        returning: "*",
        single: "single",
      });
    tables.clubs = [{ id: "clubA", name: "A", owner_id: "clubA" }];
    expect((await save(clubB)).status).toBe(403);
    expect(tables.clubs[0].name).toBe("A");
    expect(((await save(clubA)) as { data: Row }).data).toEqual({
      id: "clubA",
      name: "New",
      about: "Hi",
      owner_id: "clubA",
    });
  });

  it("clubs can't be upserted: the insert half would lack owner_id", async () => {
    const r = await run(clubA, {
      table: "clubs",
      action: "upsert",
      values: { id: "clubA", name: "A" },
    });
    expect(r.status).not.toBe(200);
  });
});

describe("nested reads and calendar", () => {
  it("refuses embeds outside the allow-list", async () => {
    const r = await run(student, {
      table: "event_participants",
      action: "select",
      columns: "*, events(*, event_participants(*))",
    });
    expect(r.status).toBe(403);
    const alias = await run(clubA, {
      table: "events",
      action: "select",
      columns: "id, club_id:hosted",
    });
    expect(alias.status).toBe(403);
    const users = await run(clubA, {
      table: "events",
      action: "select",
      columns: "id, clubs(name, password_hash)",
    });
    expect(users.status).toBe(403);
  });

  it("club calendar takes IIC events only, without review fields", async () => {
    const bad = await run(clubA, {
      table: "club_event_calendar",
      action: "insert",
      values: { club_id: "clubA", event_id: "eB" },
    });
    expect(bad.status).toBe(403);
    const ok = await run(clubA, {
      table: "club_event_calendar",
      action: "insert",
      values: { club_id: "clubA", event_id: "eI", report_status: "approved" },
      returning: "*",
      single: "single",
    });
    expect(ok.status).toBe(200);
    expect((ok as { data: Row }).data.report_status).toBeUndefined();
  });

  it("clubs can't make IIC events", async () => {
    const r = await run(clubA, {
      table: "events",
      action: "insert",
      values: { name: "x", hosted: "iic" },
      returning: "*",
      single: "single",
    });
    expect((r as { data: Row }).data.hosted).toBe("self");
  });
});

describe("withColumns", () => {
  it("adds what a rule needs, leaves * and embeds alone", () => {
    expect(withColumns("*", ["club_id"])).toBe("*");
    expect(withColumns("id, name, clubs(name)", ["id", "club_id"])).toBe(
      "id, name, clubs(name), club_id"
    );
  });
});
