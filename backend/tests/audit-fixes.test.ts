/**
 * @vitest-environment node
 *
 * tests/audit-fixes.test.ts
 *
 * Guards for the January 2027 audit: fields only the admin sets, impossible
 * values, cancelled events, lists past 1000 rows, and database faults.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, reset, supabaseAdmin, uid } from "./helpers/fake-db";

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
vi.mock("@/lib/auth/require-event-manager", () => ({
  requireEventManager: async () => ({
    manager: { userId: "c1", isAdmin: false, event: {} },
  }),
}));
vi.mock("next-auth/next", () => ({
  getServerSession: async () => ({ user: { email: "s@mlrit.ac.in" } }),
}));
vi.mock("@/lib/auth/options", () => ({ authOptions: {} }));

import { GET as listEvents } from "@/app/api/admin/events/route";
import { PATCH as editEvent } from "@/app/api/admin/events/[id]/route";
import { POST as submit } from "@/app/api/events/[id]/submit/route";
import { PATCH as editResource } from "@/app/api/admin/resources/route";
import {
  GET as listCertificates,
  POST as makeCertificates,
} from "@/app/api/club/certificates/route";
import { PATCH as editMe } from "@/app/api/me/route";
import { getActor, type Actor } from "@/lib/auth/actor";
import { passwordMark } from "@/lib/auth/password";
import { runDataRequest, type DataRequest } from "@/lib/data/gateway";
import { eventValuesProblem } from "@/lib/events/event-values";
import { isRealDate } from "@/lib/utils/real-date";
import { budgetRequestSchema } from "@/lib/admin/budget";

const json = (method: string, body: unknown, url = "http://x/api") =>
  new Request(url, { method, body: JSON.stringify(body) });
const at = (id: string) => ({ params: Promise.resolve({ id }) });
const club: Actor = { id: "c1", email: "c@x", role: "club" };
const update = (table: string, id: string, values: DataRequest["values"]) =>
  runDataRequest(supabaseAdmin as never, club, {
    table,
    action: "update",
    filters: [{ op: "eq", column: "id", value: id }],
    order: [],
    values,
  });

describe("fields only the admin sets", () => {
  it("are dropped from a club's own changes", async () => {
    reset({
      clubs: [{ id: "c1", status: "suspended", faculty_coordinator_id: "f1" }],
      events: [{ id: "e1", club_id: "c1", status: "draft" }],
    });
    await update("clubs", "c1", {
      about: "new",
      status: "active",
      faculty_coordinator_id: "c1",
    });
    await update("events", "e1", { venue: "Hall", cancel_reason: "x" });
    expect(db.clubs[0]).toMatchObject({
      about: "new",
      status: "suspended",
      faculty_coordinator_id: "f1",
    });
    expect(db.events[0]).toMatchObject({ venue: "Hall" });
    expect(db.events[0].cancel_reason).toBeUndefined();
  });
});

it("a live event with seconds in its time can still get a new text", async () => {
  const row = {
    id: "e1",
    club_id: "c1",
    status: "approved",
    start_datetime: "2027-03-01T10:00:12.5+00:00",
  };
  reset({ clubs: [{ id: "c1" }], events: [row] });
  const save = (start_datetime: string) =>
    update("events", "e1", { description: "New", start_datetime });
  expect(await save("2027-03-01T10:00:00.000Z")).toMatchObject({ status: 200 });
  expect(db.events[0].description).toBe("New");
  expect(await save("2027-03-01T10:01:00.000Z")).toMatchObject({
    status: 403,
  });
});

describe("event values", () => {
  it.each([
    [{ registration_fee: -1 }],
    [{ max_participants: 0 }],
    [{ meeting_link: "not a link" }],
    [{ contact_email: "nobody" }],
    [{ start_datetime: "2027-02-29T10:00:00Z" }],
    [{ description: "x".repeat(20_001) }],
    [{ team_min: 4, team_max: 2 }],
  ])("refuses %j", (row) => expect(eventValuesProblem(row)).toBeTruthy());

  it("lets an unfinished draft pass", () =>
    expect(
      eventValuesProblem({ name: "", meeting_link: "", max_participants: null })
    ).toBeNull());

  it("checks a changed end against the stored start", async () => {
    reset({
      events: [
        {
          id: "e1",
          club_id: "c1",
          status: "draft",
          start_datetime: "2027-03-02T10:00:00Z",
        },
      ],
    });
    const r = await update("events", "e1", {
      end_datetime: "2027-03-01T10:00:00Z",
    });
    expect(r.status).toBe(400);
  });

  it("knows which days exist", () => {
    expect(isRealDate("2028-02-29")).toBe(true);
    expect(isRealDate("2027-02-29")).toBe(false);
    expect(isRealDate("2027-04-31T09:00:00+05:30")).toBe(false);
    expect(isRealDate("abc")).toBe(false);
  });

  it("refuses an amount that rounds to nothing", () =>
    expect(
      budgetRequestSchema.safeParse({
        semester: "odd-2026",
        category: "food",
        description: "Tea",
        amount_requested: 0.004,
      }).success
    ).toBe(false));
});

describe("cancelled events", () => {
  beforeEach(() =>
    reset({ events: [{ id: uid(1), club_id: "c1", status: "cancelled" }] })
  );
  it("can't be submitted or approved again", async () => {
    const a = await submit(json("POST", {}), at(uid(1)));
    const b = await editEvent(
      json("PATCH", { status: "approved" }),
      at(uid(1))
    );
    expect([a.status, b.status]).toEqual([409, 409]);
    expect(db.events[0].status).toBe("cancelled");
  });
});

it("editing one field of a resource keeps its quantity", async () => {
  reset({ resources: [{ id: uid(1), name: "Projector", quantity: 4 }] });
  await editResource(
    json("PATCH", { location: "Store" }, `http://x/api?id=${uid(1)}`)
  );
  expect(db.resources[0]).toMatchObject({ location: "Store", quantity: 4 });
});

it("saving one profile field keeps the others", async () => {
  reset({
    users: [
      {
        id: "s1",
        email: "s@mlrit.ac.in",
        role: "user",
        first_name: "Asha",
        last_name: "Rao",
        phone_number: "9876543210",
      },
    ],
  });
  await editMe(json("PATCH", { first_name: "Usha" }));
  expect(db.users[0]).toMatchObject({
    first_name: "Usha",
    last_name: "Rao",
    full_name: "Usha Rao",
    phone_number: "9876543210",
  });
  expect((await editMe(json("PATCH", { phone_number: "1" }))).status).toBe(400);
});

describe("more than 1000 rows", () => {
  const many = Array.from({ length: 1200 }, (_, i) => ({
    id: uid(10_000 + i),
    event_id: uid(1),
    name: `P${i}`,
    roll_no: null,
    email: `p${i}@x`,
    registration_status: "approved",
    pass_type: "free",
  }));
  beforeEach(() =>
    reset({
      events: [
        {
          id: uid(1),
          name: "Big",
          club_id: "c1",
          status: "approved",
          start_datetime: "2026-01-01T10:00:00Z",
          end_datetime: "2026-01-01T12:00:00Z",
        },
      ],
      event_participants: many,
      event_winners: [],
      event_attendance: [],
    })
  );

  it("are all counted in the admin event list", async () => {
    const { data } = await (await listEvents()).json();
    expect(data.events[0].registrations).toBe(1200);
  });

  it("get one certificate each, also when pressed twice", async () => {
    const ask = () =>
      makeCertificates(
        json("POST", {
          eventId: uid(1),
          template: "classic",
          source: "registered",
          winners: false,
        })
      );
    expect((await (await ask()).json()).data.added).toBe(1200);
    expect((await (await ask()).json()).data.added).toBe(0);
    const list = await listCertificates(
      new Request(`http://x/api?eventId=${uid(1)}`)
    );
    expect((await list.json()).data.certificates).toHaveLength(1200);
  });
});

it("a database fault is not the same as being signed out", async () => {
  reset({});
  const from = vi.spyOn(supabaseAdmin, "from").mockReturnValue({
    select: () => ({
      eq: () => ({
        maybeSingle: async () => ({ data: null, error: { message: "down" } }),
      }),
    }),
  } as never);
  await expect(getActor()).rejects.toThrow();
  from.mockRestore();
  expect(await getActor()).toBeNull();
});

it("the session mark changes with the password", () => {
  expect(passwordMark("a")).toBe(passwordMark("a"));
  expect(passwordMark("a")).not.toBe(passwordMark("b"));
});
