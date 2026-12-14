/**
 * tests/dev-bypass.test.ts
 *
 * The no-password dev switch must only ever work outside production, and
 * must still require a real, active account.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const maybeSingle = vi.fn();
const listUsers = vi.fn();

vi.mock("@/lib/supabase/admin", () => ({
  supabaseAdmin: {
    from: vi.fn(() => ({
      select: () => ({
        eq: () => ({ maybeSingle }),
        order: () => ({ limit: listUsers }),
      }),
    })),
  },
}));

vi.mock("@/lib/logger", () => ({
  default: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

async function load(env: { NODE_ENV: string; flag?: string }) {
  vi.resetModules();
  vi.stubEnv("NODE_ENV", env.NODE_ENV);
  vi.stubEnv("NEXT_PUBLIC_DEV_SKIP_PASSWORD", env.flag ?? "");
  return import("@/lib/auth/credentials");
}

const row = (extra: Record<string, unknown> = {}) => ({
  id: "u1",
  email: "a@mlrit.ac.in",
  full_name: "A",
  avatar_url: null,
  password_hash: null,
  ...extra,
});

describe("dev password bypass", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    maybeSingle.mockResolvedValue({ data: row(), error: null });
  });
  afterEach(() => vi.unstubAllEnvs());

  it("signs in by email alone in development", async () => {
    const { authorizeCredentials } = await load({
      NODE_ENV: "development",
      flag: "true",
    });
    const u = await authorizeCredentials({ email: "A@mlrit.ac.in" });
    expect(u?.email).toBe("a@mlrit.ac.in");
  });

  it("is ignored in production even when the flag is set", async () => {
    const { authorizeCredentials } = await load({
      NODE_ENV: "production",
      flag: "true",
    });
    expect(await authorizeCredentials({ email: "a@mlrit.ac.in" })).toBeNull();
  });

  it("is off unless the flag is exactly true", async () => {
    const { authorizeCredentials } = await load({
      NODE_ENV: "development",
      flag: "false",
    });
    expect(await authorizeCredentials({ email: "a@mlrit.ac.in" })).toBeNull();
  });

  it("still needs an existing account", async () => {
    maybeSingle.mockResolvedValue({ data: null, error: null });
    const { authorizeCredentials } = await load({
      NODE_ENV: "development",
      flag: "true",
    });
    expect(await authorizeCredentials({ email: "nobody@x.in" })).toBeNull();
  });

  it("still refuses a blocked account", async () => {
    maybeSingle.mockResolvedValue({
      data: row({ is_active: false }),
      error: null,
    });
    const { authorizeCredentials } = await load({
      NODE_ENV: "development",
      flag: "true",
    });
    expect(await authorizeCredentials({ email: "a@mlrit.ac.in" })).toBeNull();
  });

  it("with no email, signs in as the first active account of the role", async () => {
    listUsers.mockResolvedValue({
      data: [
        row({ id: "student", role: "user" }),
        row({ id: "blocked", role: "club", is_active: false }),
        row({ id: "ok", role: "club" }),
      ],
      error: null,
    });
    const { authorizeCredentials } = await load({
      NODE_ENV: "development",
      flag: "true",
    });
    const u = await authorizeCredentials({ email: "", devPortal: "club" });
    expect(u?.id).toBe("ok");
  });

  it("with no email, does nothing in production", async () => {
    const { authorizeCredentials } = await load({
      NODE_ENV: "production",
      flag: "true",
    });
    expect(await authorizeCredentials({ email: "" })).toBeNull();
    expect(listUsers).not.toHaveBeenCalled();
  });

  it("with no email and no accounts for that role, stays signed out", async () => {
    listUsers.mockResolvedValue({ data: [], error: null });
    const { authorizeCredentials } = await load({
      NODE_ENV: "development",
      flag: "true",
    });
    expect(await authorizeCredentials({ devPortal: "admin" })).toBeNull();
  });
});
