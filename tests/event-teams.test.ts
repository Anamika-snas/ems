/**
 * @vitest-environment node
 *
 * tests/event-teams.test.ts
 *
 * /api/events/[id]/teams: only eligible students create or join teams,
 * database refusals become clear messages, and each viewer sees only what
 * they should (students their own team, the club every team).
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Actor } from "@/lib/auth/actor";

const EVENT_ID = "11111111-1111-4111-8111-111111111111";
const actor = { current: null as Actor | null };
const rpc = vi.fn();
type Row = Record<string, unknown>;
const tables: Record<string, Row[]> = {};

vi.mock("@/lib/auth/actor", () => ({
  getActor: async () => actor.current,
}));
const profileRoll = vi.hoisted(() => ({
  current: "23R21A0501" as string | null,
}));
vi.mock("@/lib/college/student-profile", async (orig) => {
  const real = await orig<typeof import("@/lib/college/student-profile")>();
  return {
    ...real,
    loadStudentProfile: async (email: string) => ({
      email,
      name: "Test Student",
      roll_no: profileRoll.current,
      branch: "CSE",
      year_of_study: 3,
      department_id: "d-cse",
      department: "CSE",
      section: "A",
      phone: "9876543210",
    }),
    saveParticipantDetails: async () => {},
  };
});
vi.mock("@/lib/logger", () => ({
  default: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));
vi.mock("@/lib/supabase/admin", () => ({
  supabaseAdmin: {
    rpc: (...a: unknown[]) => rpc(...a),
    from(table: string) {
      const filters: ((r: Row) => boolean)[] = [];
      const q = {
        select: () => q,
        order: () => q,
        limit: () => q,
        // Attendance lookup (email or roll): nobody is checked in here.
        or: () => q,
        upsert: async () => ({ error: null }),
        eq(c: string, v: unknown) {
          filters.push((r) => r[c] === v);
          return q;
        },
        ilike(c: string, v: string) {
          filters.push((r) => String(r[c]).toLowerCase() === v.toLowerCase());
          return q;
        },
        in(c: string, v: unknown[]) {
          filters.push((r) => v.includes(r[c]));
          return q;
        },
        rows: () =>
          (tables[table] ?? []).filter((r) => filters.every((f) => f(r))),
        maybeSingle: async () => ({ data: q.rows()[0] ?? null, error: null }),
        then: (ok: (v: unknown) => unknown) =>
          Promise.resolve({ data: q.rows(), error: null }).then(ok),
      };
      return q;
    },
  },
}));

const { GET, POST } = await import("@/app/api/events/[id]/teams/route");

const ctx = { params: Promise.resolve({ id: EVENT_ID }) };
const post = (body: unknown) =>
  POST(
    new Request("http://x", { method: "POST", body: JSON.stringify(body) }),
    ctx
  );

const student: Actor = {
  id: "s1",
  email: "23r21a0501@mlrit.ac.in",
  role: "student",
};
const club: Actor = { id: "club1", email: "c@club.in", role: "club" };
const at = (days: number) => new Date(Date.now() + days * 864e5).toISOString();

beforeEach(() => {
  vi.clearAllMocks();
  actor.current = student;
  tables.events = [
    {
      id: EVENT_ID,
      status: "approved",
      club_id: "club1",
      hosted: "self",
      participation: "team",
      team_min: 2,
      team_max: 3,
      start_datetime: at(5),
      end_datetime: at(6),
    },
  ];
  tables.users = [{ id: "s1", name: "Ravi" }];
  tables.event_teams = [
    {
      id: "t1",
      event_id: EVENT_ID,
      name: "Alpha",
      invite_code: "ABC123",
      leader_email: "23r21a0501@mlrit.ac.in",
    },
    {
      id: "t2",
      event_id: EVENT_ID,
      name: "Beta",
      invite_code: "XYZ789",
      leader_email: "x@mlrit.ac.in",
    },
  ];
  tables.event_team_members = [
    {
      team_id: "t1",
      event_id: EVENT_ID,
      email: "23r21a0501@mlrit.ac.in",
      name: "Ravi",
      role: "leader",
      joined_at: "1",
    },
    {
      team_id: "t2",
      event_id: EVENT_ID,
      email: "x@mlrit.ac.in",
      name: "X",
      role: "leader",
      joined_at: "1",
    },
    {
      team_id: "t2",
      event_id: EVENT_ID,
      email: "y@mlrit.ac.in",
      name: "Y",
      role: "member",
      joined_at: "2",
    },
  ];
  rpc.mockResolvedValue({ data: "t9", error: null });
});

describe("POST create / join", () => {
  it("creates a team for an eligible student", async () => {
    const res = await post({ action: "create", name: "Gamma" });
    expect(res.status).toBe(201);
    expect(rpc).toHaveBeenCalledWith("team_create", {
      p_event_id: EVENT_ID,
      p_team_name: "Gamma",
      p_email: student.email,
      p_name: "Test Student",
      p_ticket_id: null,
    });
  });

  it("refuses clubs and signed-out users", async () => {
    actor.current = club;
    expect((await post({ action: "join", code: "ABC123" })).status).toBe(403);
    actor.current = null;
    expect((await post({ action: "join", code: "ABC123" })).status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("checks each member's year", async () => {
    tables.events[0].eligible_years = [1];
    const res = await post({ action: "join", code: "abc123" });
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/Only for 1st years/);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("refuses solo events", async () => {
    tables.events[0].participation = "individual";
    expect((await post({ action: "create", name: "Gamma" })).status).toBe(409);
  });

  it("turns database refusals into messages", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "TEAM_FULL" } });
    const res = await post({ action: "join", code: "ABC123" });
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/already full/);
  });

  it("rejects a bad invite code", async () => {
    expect((await post({ action: "join", code: "no" })).status).toBe(400);
  });
});

describe("POST leave / remove", () => {
  it("passes the member to remove", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    const res = await post({ action: "remove", email: "y@mlrit.ac.in" });
    expect(res.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("team_leave", {
      p_event_id: EVENT_ID,
      p_email: student.email,
      p_member: "y@mlrit.ac.in",
    });
  });

  it("leader with members can't leave", async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { message: "LEADER_HAS_MEMBERS" },
    });
    expect((await post({ action: "leave" })).status).toBe(409);
  });
});

describe("GET", () => {
  it("students see only their own team", async () => {
    const res = await GET(new Request("http://x"), ctx);
    const { data } = await res.json();
    expect(data.teams).toBeNull();
    expect(data.mine).toMatchObject({ name: "Alpha", complete: false });
    expect(data.mine.members[0]).toMatchObject({
      role: "leader",
      branch: "CSE",
    });
  });

  it("the event's club sees every team", async () => {
    actor.current = club;
    const { data } = await (await GET(new Request("http://x"), ctx)).json();
    expect(data.mine).toBeNull();
    expect(data.teams.map((t: { name: string }) => t.name)).toEqual([
      "Alpha",
      "Beta",
    ]);
    expect(data.teams[1].complete).toBe(true);
  });

  it("another club sees nothing", async () => {
    actor.current = { ...club, id: "club2" };
    const { data } = await (await GET(new Request("http://x"), ctx)).json();
    expect(data.teams).toBeNull();
    expect(data.mine).toBeNull();
  });
});
