/**
 * tests/event-registration.test.ts
 *
 * Unit tests for POST / DELETE /api/events/[id]/registration.
 * The seat logic itself lives in SQL (register_for_event); these tests cover
 * auth, validation, the RPC call shape and DB-error → HTTP mapping.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

const getServerSession = vi.fn();
const rpc = vi.fn();

vi.mock("next-auth/next", () => ({
  getServerSession: (...args: unknown[]) => getServerSession(...args),
}));
vi.mock("@/lib/auth/options", () => ({ authOptions: {} }));
// The event row the rules check reads (open for registration by default),
// the caller's existing registration (none) and the seat count.
const LIVE = {
  status: "approved",
  publish_at: null as string | null,
  start_datetime: "2999-01-01T00:00:00.000Z",
};
const eventRow = vi.hoisted(() => ({ current: null as unknown, taken: 0 }));
vi.mock("@/lib/supabase/admin", () => ({
  supabaseAdmin: {
    rpc: (...args: unknown[]) => rpc(...args),
    from: (table: string) => {
      const chain = {
        select: () => chain,
        eq: () => chain,
        neq: () => chain,
        ilike: () => chain,
        or: () => chain,
        order: () => chain,
        limit: () => chain,
        upsert: () => Promise.resolve({ error: null }),
        maybeSingle: () =>
          Promise.resolve({
            data: table === "events" ? eventRow.current : null,
            error: null,
          }),
        then: (ok: (v: unknown) => unknown) =>
          Promise.resolve({ count: eventRow.taken, error: null }).then(ok),
      };
      return chain;
    },
  },
}));
const actorRole = { current: "student" };
vi.mock("@/lib/auth/actor", () => ({
  getActor: async () => {
    const s = await getServerSession();
    return s?.user?.email
      ? { id: "u1", email: s.user.email, role: actorRole.current }
      : null;
  },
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
  default: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

import { POST, DELETE } from "@/app/api/events/[id]/registration/route";

const EVENT = "e1000000-0000-4000-a000-000000000001";
const TICKET = "7c000001-0000-4000-a000-000000000001";
const ctx = (id = EVENT) => ({ params: Promise.resolve({ id }) });
const post = (body?: unknown, id?: string) =>
  POST(
    new Request(`http://localhost/api/events/${id ?? EVENT}/registration`, {
      method: "POST",
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    ctx(id)
  );
const del = () =>
  DELETE(
    new Request(`http://localhost/api/events/${EVENT}/registration`, {
      method: "DELETE",
    }),
    ctx()
  );

const row = {
  id: "11111111-1111-4111-8111-111111111111",
  pass_type: "general",
  registration_status: "approved",
  registration_date: "2026-11-23T00:00:00Z",
  ticket_id: null,
};

describe("POST /api/events/[id]/registration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    eventRow.current = { ...LIVE };
    eventRow.taken = 0;
    getServerSession.mockResolvedValue({
      user: { id: "u1", name: "Asha", email: "asha@mlrit.ac.in" },
    });
  });

  it("rejects signed-out users", async () => {
    getServerSession.mockResolvedValue(null);
    const res = await post({});
    expect(res.status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("rejects a bad event id", async () => {
    const res = await post({}, "not-a-uuid");
    expect(res.status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("rejects a bad ticket id", async () => {
    const res = await post({ ticket_id: "nope" });
    expect(res.status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("registers with the session identity and returns 201", async () => {
    rpc.mockResolvedValue({
      data: [{ ...row, already_registered: false }],
      error: null,
    });
    const res = await post({ ticket_id: TICKET });
    expect(res.status).toBe(201);
    expect(rpc).toHaveBeenCalledWith("register_for_event", {
      p_event_id: EVENT,
      p_name: "Test Student",
      p_email: "asha@mlrit.ac.in",
      p_ticket_id: TICKET,
    });
    const body = await res.json();
    expect(body.data).toEqual(row);
  });

  it("accepts an empty body", async () => {
    rpc.mockResolvedValue({
      data: [{ ...row, already_registered: false }],
      error: null,
    });
    const res = await post();
    expect(res.status).toBe(201);
    expect(rpc.mock.calls[0][1].p_ticket_id).toBeNull();
  });

  it("returns 200 with the existing row when already registered", async () => {
    rpc.mockResolvedValue({
      data: [{ ...row, already_registered: true }],
      error: null,
    });
    const res = await post({});
    expect(res.status).toBe(200);
  });

  it.each([
    ["EVENT_NOT_FOUND", 404],
    ["EVENT_NOT_OPEN", 409],
    ["EVENT_ENDED", 409],
    ["TICKET_REQUIRED", 400],
    ["TICKET_NOT_FOUND", 400],
    ["connection reset", 500],
  ])("maps DB error %s to %i", async (message, status) => {
    rpc.mockResolvedValue({ data: null, error: { message } });
    const res = await post({});
    expect(res.status).toBe(status);
  });
});

describe("DELETE /api/events/[id]/registration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getServerSession.mockResolvedValue({
      user: { id: "u1", name: "Asha", email: "asha@mlrit.ac.in" },
    });
  });

  it("rejects signed-out users", async () => {
    getServerSession.mockResolvedValue(null);
    expect((await del()).status).toBe(401);
  });

  it("cancels the caller's registration", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    const res = await del();
    expect(res.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("cancel_event_registration", {
      p_event_id: EVENT,
      p_email: "asha@mlrit.ac.in",
    });
  });

  it("returns 404 when there was nothing to cancel", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    expect((await del()).status).toBe(404);
  });

  it("returns 409 after the event ended", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "EVENT_ENDED" } });
    expect((await del()).status).toBe(409);
  });
});

describe("POST before go-live", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getServerSession.mockResolvedValue({
      user: { id: "u1", name: "Asha", email: "asha@mlrit.ac.in" },
    });
  });

  it("refuses registration until the event is live", async () => {
    eventRow.current = { ...LIVE, publish_at: "2998-01-01T00:00:00.000Z" };
    const res = await post({});
    expect(res.status).toBe(409);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("refuses students outside the eligible years", async () => {
    // asha@mlrit.ac.in has no roll number, so a year-limited event refuses.
    eventRow.current = { ...LIVE, eligible_years: [3] };
    const res = await post({});
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/college email/);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("refuses when the event is full", async () => {
    eventRow.current = { ...LIVE, max_participants: 2 };
    eventRow.taken = 2;
    const res = await post({});
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/full/);
    expect(rpc).not.toHaveBeenCalled();
  });
  it("says full when the last seat went to someone else meanwhile", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "EVENT_FULL" } });
    const res = await post();
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/full/i);
  });

  it("needs a college roll number", async () => {
    eventRow.current = { ...LIVE };
    profileRoll.current = null;
    const res = await post({});
    profileRoll.current = "23R21A0501";
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/roll number/);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("refuses students outside the eligible departments", async () => {
    eventRow.current = { ...LIVE, target_department_ids: ["d-ece"] };
    getServerSession.mockResolvedValue({
      user: { id: "u1", name: "Ravi", email: "23r21a0501@mlrit.ac.in" },
    });
    const res = await post({});
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/departments/);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("refuses clubs and other non-student accounts", async () => {
    eventRow.current = { ...LIVE };
    actorRole.current = "club";
    const res = await post({});
    actorRole.current = "student";
    expect(res.status).toBe(403);
    expect((await res.json()).error).toMatch(/Only students/);
    expect(rpc).not.toHaveBeenCalled();
  });
});
