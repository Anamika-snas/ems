/**
 * tests/admin-guard.test.ts
 *
 * requireAdmin (lib/auth/require-admin.ts) and the admin user route's
 * self-protection: the admin can't block or demote their own account.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

const { getServerSession, maybeSingle, update } = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  maybeSingle: vi.fn(),
  update: vi.fn(),
}));

vi.mock("next-auth/next", () => ({ getServerSession }));
vi.mock("@/app/api/auth/[...nextauth]/route", () => ({ authOptions: {} }));
vi.mock("@/lib/logger", () => ({
  default: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock("@/lib/supabase/admin", () => ({
  supabaseAdmin: {
    from: vi.fn(() => ({
      select: () => ({ eq: () => ({ maybeSingle }) }),
      update: (row: unknown) => {
        update(row);
        return {
          eq: () => ({
            select: () => ({
              maybeSingle: () =>
                Promise.resolve({ data: { id: "x" }, error: null }),
            }),
          }),
        };
      },
    })),
  },
}));

import { requireAdmin } from "@/lib/auth/require-admin";
import { PATCH as patchUser } from "@/app/api/admin/users/[id]/route";

const ADMIN_ID = "6f1c2a64-7d2e-4f1b-9a51-2f0f3c8e9b10";
const OTHER_ID = "0b6e5d8a-3c1f-4e2a-8b7d-9f1e2d3c4b5a";

function session(email = "admin@mlrit.ac.in") {
  getServerSession.mockResolvedValue({ user: { email } });
}

function row(overrides: Record<string, unknown> = {}) {
  return {
    data: {
      id: ADMIN_ID,
      email: "admin@mlrit.ac.in",
      role: "admin",
      ...overrides,
    },
    error: null,
  };
}

function req(body: unknown) {
  return new Request("http://test/api/admin/users/x", {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

describe("requireAdmin", () => {
  beforeEach(() => vi.clearAllMocks());

  it("401 when signed out", async () => {
    getServerSession.mockResolvedValue(null);
    const g = await requireAdmin();
    expect(g.error?.status).toBe(401);
  });

  it("403 for a non-admin role", async () => {
    session();
    maybeSingle.mockResolvedValue(row({ role: "club" }));
    const g = await requireAdmin();
    expect(g.error?.status).toBe(403);
  });

  it("403 for a blocked admin", async () => {
    session();
    maybeSingle.mockResolvedValue(row({ is_active: false }));
    const g = await requireAdmin();
    expect(g.error?.status).toBe(403);
  });

  it("passes an active admin", async () => {
    session();
    maybeSingle.mockResolvedValue(row());
    const g = await requireAdmin();
    expect(g.admin?.id).toBe(ADMIN_ID);
  });
});

describe("PATCH /api/admin/users/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    session();
    maybeSingle.mockResolvedValue(row());
  });

  const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

  it("refuses to block your own account", async () => {
    const res = await patchUser(req({ is_active: false }), ctx(ADMIN_ID));
    expect(res.status).toBe(400);
    expect(update).not.toHaveBeenCalled();
  });

  it("refuses to drop your own admin role", async () => {
    const res = await patchUser(req({ role: "user" }), ctx(ADMIN_ID));
    expect(res.status).toBe(400);
    expect(update).not.toHaveBeenCalled();
  });

  it("blocks another account", async () => {
    const res = await patchUser(req({ is_active: false }), ctx(OTHER_ID));
    expect(res.status).toBe(200);
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ is_active: false })
    );
  });

  it("rejects unknown fields", async () => {
    const res = await patchUser(req({ password_hash: "x" }), ctx(OTHER_ID));
    expect(res.status).toBe(400);
    expect(update).not.toHaveBeenCalled();
  });
});

describe("admin event schemas", async () => {
  const { adminCreateEventSchema, adminUpdateEventSchema } =
    await import("@/lib/api/schemas");
  const base = {
    name: "Hack Night",
    start_datetime: "2026-12-10T10:00:00.000Z",
    end_datetime: "2026-12-10T18:00:00.000Z",
  };

  it("admin-added events go live by default", () => {
    const r = adminCreateEventSchema.parse(base);
    expect(r.status).toBe("approved");
    expect(r.event_type).toBe("free");
  });

  it("rejects end before start", () => {
    const r = adminCreateEventSchema.safeParse({
      ...base,
      end_datetime: "2026-12-09T10:00:00.000Z",
    });
    expect(r.success).toBe(false);
  });

  it("cannot create an event as hidden or set unknown fields", () => {
    expect(
      adminCreateEventSchema.safeParse({ ...base, status: "rejected" }).success
    ).toBe(false);
    expect(
      adminCreateEventSchema.safeParse({ ...base, hosted: "iic" }).success
    ).toBe(false);
  });

  it("an update needs at least one change", () => {
    expect(adminUpdateEventSchema.safeParse({}).success).toBe(false);
    expect(
      adminUpdateEventSchema.safeParse({ status: "rejected" }).success
    ).toBe(true);
  });
});
