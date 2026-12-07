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
vi.mock("@/app/api/auth/[...nextauth]/route", () => ({ authOptions: {} }));
// The event row the go-live check reads (live by default).
const eventRow = vi.hoisted(() => ({
  current: { status: "approved", publish_at: null as string | null },
}));
vi.mock("@/lib/supabase/admin", () => ({
  supabaseAdmin: {
    rpc: (...args: unknown[]) => rpc(...args),
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: () =>
            Promise.resolve({ data: eventRow.current, error: null }),
        }),
      }),
    }),
  },
}));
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
      p_name: "Asha",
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
    eventRow.current = { status: "approved", publish_at: "2999-01-01T00:00:00.000Z" };
    try {
      const res = await post({});
      expect(res.status).toBe(409);
      expect(rpc).not.toHaveBeenCalled();
    } finally {
      eventRow.current = { status: "approved", publish_at: null };
    }
  });
});
