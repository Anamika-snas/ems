/**
 * @vitest-environment node
 *
 * tests/register-college.test.ts
 *
 * New student accounts need a college email; older accounts without a
 * password can still be claimed.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

const db = vi.hoisted(() => ({
  existing: null as null | {
    id: string;
    password_hash: string | null;
    role?: string;
  },
  insert: vi.fn(async () => ({ error: null })),
}));

vi.mock("@/lib/logger", () => ({
  default: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));
vi.mock("@/lib/auth/password", () => ({
  hashPassword: vi.fn(async () => "hash"),
}));
vi.mock("@/lib/supabase/admin", () => ({
  supabaseAdmin: {
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: db.existing, error: null }),
        }),
      }),
      insert: db.insert,
      update: () => ({
        eq: () => ({
          is: () => ({
            select: async () => ({ data: [{ id: "u1" }], error: null }),
          }),
        }),
      }),
    }),
  },
}));

import { POST } from "@/app/api/auth/register/route";

const req = (email: string) =>
  new Request("http://x/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ email, password: "longenough", full_name: "Test" }),
  }) as never;

describe("register: college email", () => {
  beforeEach(() => {
    db.existing = null;
    db.insert.mockClear();
  });

  it("refuses a new non-college email", async () => {
    const res = await POST(req("someone@gmail.com"));
    expect(res.status).toBe(400);
    expect(db.insert).not.toHaveBeenCalled();
  });

  it("creates a college account", async () => {
    const res = await POST(req("24R21A0501@MLRIT.ac.in"));
    expect(res.status).toBe(201);
    expect(db.insert).toHaveBeenCalled();
  });

  it("still lets an old passwordless account set a password", async () => {
    db.existing = { id: "u1", password_hash: null };
    const res = await POST(req("someone@gmail.com"));
    expect(res.status).toBe(200);
  });

  it("never lets anyone claim a staff account without a password", async () => {
    for (const role of ["admin", "club", "faculty", "something-new"]) {
      db.existing = { id: "u1", password_hash: null, role };
      const res = await POST(req("boss@mlrit.ac.in"));
      expect(res.status).toBe(400);
    }
  });
});
