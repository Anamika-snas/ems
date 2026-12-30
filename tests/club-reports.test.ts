import { beforeEach, describe, expect, it, vi } from "vitest";

const { actor, loadReport } = vi.hoisted(() => ({
  actor: {
    current: null as null | { id: string; role: string; email: string },
  },
  loadReport: vi.fn(async () => ({ summary: {} })),
}));

vi.mock("@/lib/auth/actor", () => ({ getActor: async () => actor.current }));
vi.mock("@/lib/reports/load-report", async (orig) => ({
  ...(await orig<typeof import("@/lib/reports/load-report")>()),
  loadReport,
}));
vi.mock("@/lib/supabase/admin", () => ({ supabaseAdmin: {} }));

import { GET } from "@/app/api/club/reports/route";

const req = (qs: string) => new Request(`http://x/api/club/reports?${qs}`);

describe("GET /api/club/reports", () => {
  beforeEach(() => loadReport.mockClear());

  it("needs sign-in", async () => {
    actor.current = null;
    expect((await GET(req("from=2026-01-01&to=2026-06-30"))).status).toBe(401);
  });

  it("refuses students", async () => {
    actor.current = { id: "s1", role: "student", email: "s@x" };
    expect((await GET(req("from=2026-01-01&to=2026-06-30"))).status).toBe(403);
    expect(loadReport).not.toHaveBeenCalled();
  });

  it("limits a club to its own events, ignoring any club id in the URL", async () => {
    actor.current = { id: "club-a", role: "club", email: "c@x" };
    const res = await GET(req("from=2026-01-01&to=2026-06-30&club_id=club-b"));
    expect(res.status).toBe(200);
    expect(loadReport).toHaveBeenCalledWith(
      "2026-01-01",
      "2026-06-30",
      "club-a"
    );
  });

  it("rejects bad dates", async () => {
    actor.current = { id: "club-a", role: "club", email: "c@x" };
    expect((await GET(req("from=2026-06-30&to=2026-01-01"))).status).toBe(400);
  });
});
