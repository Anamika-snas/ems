/** Seat counts must include every registration, however many pages. */

import { beforeEach, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ rows: 0, reads: 0, giveCount: true }));
vi.mock("@/lib/supabase/admin", () => ({
  supabaseAdmin: {
    from: (table: string) => {
      let range = [0, 999];
      const q: Record<string, unknown> = {};
      for (const m of ["select", "eq", "or", "order", "ilike"]) q[m] = () => q;
      q.range = (a: number, b: number) => ((range = [a, b]), q);
      q.then = (ok: (v: unknown) => void) => {
        if (table === "events")
          return ok({
            data: [{ id: "e1", name: "Fest", status: "approved" }],
            error: null,
          });
        if (table !== "event_participants")
          return ok({ data: [], error: null });
        db.reads += 1;
        const n = Math.max(0, Math.min(db.rows, range[1] + 1) - range[0]);
        ok({
          data: Array.from({ length: n }, () => ({ event_id: "e1" })),
          count: db.giveCount ? db.rows : null,
          error: null,
        });
      };
      return q;
    },
  },
}));
import { loadExploreEvents } from "@/lib/student/explore";

beforeEach(() => {
  db.reads = 0;
  db.giveCount = true;
});

it.each([0, 1, 999, 1000, 1001, 2000, 4321])(
  "counts all of %i registrations",
  async (n) => {
    db.rows = n;
    for (db.giveCount of [true, false]) {
      const [e] = await loadExploreEvents(null);
      expect(e.registrations).toBe(n);
    }
  }
);
