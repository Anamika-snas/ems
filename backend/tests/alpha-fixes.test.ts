/**
 * @vitest-environment node
 *
 * tests/alpha-fixes.test.ts
 *
 * Guards for the alpha test report: admin lists past 1000 rows (EMS-007),
 * students found without naming "student" (EMS-006), club role needs a club
 * (EMS-019), no public server actions (EMS-002), upload types (EMS-003).
 */

import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, reset, uid } from "./helpers/fake-db";

vi.mock("@/lib/supabase/admin", async () => ({
  supabaseAdmin: (await import("./helpers/fake-db")).supabaseAdmin,
}));
vi.mock("@/lib/logger", () => ({
  default: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock("@/lib/audit/log", () => ({ audit: vi.fn() }));
vi.mock("@/lib/auth/require-admin", () => ({
  requireAdmin: async () => ({ admin: { id: "boss", email: "boss@x" } }),
}));
vi.mock("@/lib/auth/actor", () => ({
  getActor: async () => ({ id: "c1", email: "c@x", role: "club" }),
}));
vi.mock("@/lib/api/storage-auth", () => ({
  CLUB_PREFIX: "clubs/",
  authorizeEventStoragePath: async () => true,
}));

import { GET as listUsers } from "@/app/api/admin/users/route";
import { GET as listStudents } from "@/app/api/admin/students/route";
import { PATCH } from "@/app/api/admin/users/[id]/route";
import { POST as upload } from "@/app/api/storage/upload/route";
import { readAllIn } from "@/lib/supabase/read-all";

const user = (i: number, role = "user") => ({
  id: uid(i),
  email: `u${i}@mlrit.ac.in`,
  role,
  created_at: "2026-12-01T00:00:00Z",
});

describe("admin lists", () => {
  beforeEach(() =>
    reset({
      users: [
        ...Array.from({ length: 1512 }, (_, i) => user(i + 1)),
        user(9001, "admin"),
        user(9002, "club"),
        user(9003, "faculty"),
      ],
      event_participants: Array.from({ length: 1200 }, (_, i) => ({
        id: uid(20000 + i),
        email: "U7@mlrit.ac.in",
      })),
    })
  );

  it("shows every account", async () => {
    const { data } = await (await listUsers()).json();
    expect(data.users).toHaveLength(1515);
    expect(new Set(data.users.map((u: { id: string }) => u.id)).size).toBe(
      1515
    );
  });

  it("shows every student, no staff, and counts all registrations", async () => {
    const { data } = await (await listStudents()).json();
    expect(data.students).toHaveLength(1512);
    const u7 = data.students.find((s: { id: string }) => s.id === uid(7));
    expect(u7.registrations).toBe(1200);
  });
});

it("reads long id lists in parts", async () => {
  const sizes: number[] = [];
  const res = await readAllIn(
    Array.from({ length: 400 }, (_, i) => uid(i)),
    async (part) => {
      sizes.push(part.length);
      return { data: part, error: null };
    }
  );
  expect(sizes).toEqual([150, 150, 100]);
  expect(res.data).toHaveLength(400);
});

describe("changing an account to Club", () => {
  const patch = (i: number) =>
    PATCH(
      new Request("http://x", {
        method: "PATCH",
        body: JSON.stringify({ role: "club" }),
      }),
      { params: Promise.resolve({ id: uid(i) }) }
    );
  beforeEach(() =>
    reset({ users: [user(1), user(2)], clubs: [{ id: uid(2), name: "Chess" }] })
  );

  it("is refused without a club record", async () => {
    const res = await patch(1);
    expect(res.status).toBe(409);
    expect(db.users[0].role).toBe("user");
  });
  it("works when the club exists", async () => {
    expect((await patch(2)).status).toBe(200);
    expect(db.users[1].role).toBe("club");
  });
});

describe("uploads", () => {
  const send = (type: string, size = 10) => {
    const form = new FormData();
    form.set("bucket", "event-assets");
    form.set("path", `${uid(1)}/banners/x.bin`);
    form.set("file", new Blob([new Uint8Array(size)], { type }));
    return upload(
      new Request("http://x", { method: "POST", body: form }) as never
    );
  };
  it("refuses SVG, web pages, programs and big files", async () => {
    for (const t of [
      "image/svg+xml",
      "text/html",
      "application/x-msdownload",
      "",
    ])
      expect((await send(t)).status, t).toBeGreaterThanOrEqual(400);
    expect((await send("image/png", 6 * 1024 * 1024)).status).toBe(400);
  });
});

it("has no server actions: each one is an address anybody can call", () => {
  const root = path.resolve(__dirname, "..");
  const files = ["app", "lib"].flatMap((d) =>
    (fs.readdirSync(path.join(root, d), { recursive: true }) as string[])
      .filter((f) => /\.tsx?$/.test(f))
      .map((f) => path.join(root, d, f))
  );
  expect(files.length).toBeGreaterThan(50);
  expect(
    files.filter((f) =>
      /^\s*["']use server["']/m.test(fs.readFileSync(f, "utf8"))
    )
  ).toEqual([]);
});
