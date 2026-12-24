/**
 * tests/student-portal.test.ts
 *
 * Student portal flows across the student, club and admin portals, through
 * the real routes and role guards. Only the session and the database are
 * stand-ins (tests/helpers/fake-db.ts).
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({ email: null as string | null }));
vi.mock("next-auth/next", () => ({
  getServerSession: async () =>
    session.email ? { user: { email: session.email } } : null,
}));
vi.mock("next-auth", () => ({
  getServerSession: async () =>
    session.email ? { user: { email: session.email } } : null,
}));
vi.mock("@/app/api/auth/[...nextauth]/route", () => ({ authOptions: {} }));
vi.mock("@/lib/logger", () => ({
  default: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock("@/lib/supabase/admin", async () => ({
  supabaseAdmin: (await import("./helpers/fake-db")).supabaseAdmin,
}));
vi.stubEnv("NEXTAUTH_SECRET", "test-secret-for-checkin-tokens");

import { db, reset, rpcs, uid } from "./helpers/fake-db";
import * as follow from "@/app/api/clubs/[id]/follow/route";
import * as apply from "@/app/api/clubs/[id]/apply/route";
import * as membership from "@/app/api/clubs/[id]/membership/route";
import * as recruitment from "@/app/api/club/recruitment/route";
import * as applications from "@/app/api/club/applications/route";
import * as suggestions from "@/app/api/suggestions/route";
import * as adminSuggestions from "@/app/api/admin/suggestions/route";
import * as feedback from "@/app/api/events/[id]/feedback/route";
import * as invites from "@/app/api/events/[id]/invites/route";
import * as volunteers from "@/app/api/events/[id]/volunteers/route";
import * as options from "@/app/api/events/[id]/student-options/route";
import * as registration from "@/app/api/events/[id]/registration/route";
import * as checkin from "@/app/api/events/[id]/checkin/route";
import * as checkinPass from "@/app/api/events/[id]/checkin-pass/route";
import * as adminEvent from "@/app/api/admin/events/[id]/route";
import * as review from "@/app/api/admin/events/[id]/review/route";
import * as data from "@/app/api/data/route";
import * as certificates from "@/app/api/club/certificates/route";
import * as announcements from "@/app/api/announcements/route";
import * as notifications from "@/app/api/me/notifications/route";
import * as dashboard from "@/app/api/me/dashboard/route";
import * as meRoute from "@/app/api/me/route";
import * as myCertificates from "@/app/api/me/certificates/route";
import * as registrations from "@/app/api/me/registrations/route";
import * as teams from "@/app/api/me/teams/route";
import * as activity from "@/app/api/me/activity/route";
import * as explore from "@/app/api/events/explore/route";
import * as verify from "@/app/api/certificates/verify/route";

const ASHA = { id: uid(1), email: "24r21a0501@mlrit.ac.in" };
const RAVI = { id: uid(2), email: "24r21a0502@mlrit.ac.in" };
const CLUB = { id: uid(3), email: "code@mlrit.ac.in" };
const OTHER_CLUB = { id: uid(4), email: "lit@mlrit.ac.in" };
const ADMIN = { id: uid(5), email: "admin@mlrit.ac.in" };
const EVENT = uid(10);
const PAST = uid(11);
const DRAFT = uid(12);
const REG = uid(20);
const days = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();

const as = (u: { email: string } | null) => {
  session.email = u?.email ?? null;
};
type Handler = (req: Request, ctx: never) => Promise<Response>;
/** Calls a route handler; returns status and parsed body. */
async function call(
  h: unknown,
  o: { id?: string; body?: unknown; query?: string } = {}
) {
  const res = await (h as Handler)(
    new Request(`http://x/api${o.query ?? ""}`, {
      method: o.body === undefined ? "GET" : "POST",
      ...(o.body === undefined ? {} : { body: JSON.stringify(o.body) }),
    }),
    { params: Promise.resolve({ id: o.id }) } as never
  );
  const json = await res.json();
  return { status: res.status, data: json.data, error: json.error as string };
}
const inbox = (u: { id: string }, kind?: string) =>
  (db.notifications ?? []).filter(
    (n) => n.user_id === u.id && (!kind || n.kind === kind)
  );

beforeEach(() => {
  const event = (o: object) => ({
    club_id: CLUB.id,
    hosted: "self",
    status: "approved",
    publish_at: null,
    archived_at: null,
    participation: "individual",
    venue: "Main hall",
    category: "workshop",
    allow_cancellation: true,
    cancellation_closes_at: null,
    anonymous_feedback: true,
    approved_details: null,
    changes_requested_at: null,
    cancelled_at: null,
    ...o,
  });
  reset({
    users: [
      { ...ASHA, role: "user", full_name: "Asha", phone_number: "9876543210" },
      { ...RAVI, role: "user", full_name: "Ravi", phone_number: "9876543211" },
      { ...CLUB, role: "club", full_name: "Code" },
      { ...OTHER_CLUB, role: "club", full_name: "Lit" },
      { ...ADMIN, role: "admin", full_name: "Admin" },
    ],
    clubs: [
      { id: CLUB.id, name: "CODE Club", is_active: true, join_mode: "open" },
      { id: OTHER_CLUB.id, name: "LIT", is_active: true, join_mode: "open" },
    ],
    departments: [],
    events: [
      event({
        id: EVENT,
        name: "AI Workshop",
        start_datetime: days(5),
        end_datetime: days(5.2),
      }),
      event({
        id: PAST,
        name: "Hack Night",
        category: "hackathon",
        start_datetime: days(-3),
        end_datetime: days(-2),
        results_status: "published",
      }),
      event({
        id: DRAFT,
        name: "Secret plan",
        status: "draft",
        start_datetime: days(9),
        end_datetime: days(10),
      }),
    ],
    event_participants: [
      {
        id: REG,
        event_id: EVENT,
        email: ASHA.email,
        name: "Asha",
        roll_no: "24R21A0501",
        pass_type: "general",
        registration_status: "approved",
        registration_date: days(-1),
      },
    ],
    event_attendance: [],
  });
});

const attend = (u: { email: string }, event_id = PAST) =>
  db.event_attendance.push({
    id: uid(900 + db.event_attendance.length),
    event_id,
    email: u.email,
    roll_no: u.email.slice(0, 10).toUpperCase(),
    created_at: days(-2.5),
  });

describe("who may call the student routes", () => {
  it("turns away signed-out visitors, clubs and blocked students", async () => {
    for (const h of [
      notifications.GET,
      dashboard.GET,
      registrations.GET,
      activity.GET,
      suggestions.GET,
    ]) {
      as(null);
      expect((await call(h)).status).toBe(401);
      as(CLUB);
      expect((await call(h)).status).toBe(403);
    }
    db.users[0].is_active = false;
    as(ASHA);
    expect((await call(dashboard.GET)).status).toBe(401);
  });
});

describe("explore and dashboard", () => {
  it("shows approved events only, with the student's own state", async () => {
    as(ASHA);
    const { data } = await call(explore.GET);
    const names = data.events.map((e: { name: string }) => e.name);
    expect(names).toContain("AI Workshop");
    expect(names).not.toContain("Secret plan");
    const ev = data.events.find((e: { id: string }) => e.id === EVENT);
    expect(ev).toMatchObject({ registered: true, registrations: 1 });
    as(RAVI);
    const ravi = (await call(explore.GET)).data.events.find(
      (e: { id: string }) => e.id === EVENT
    );
    expect(ravi).toMatchObject({ registered: false, can_register: true });
  });

  it("never sends the meeting link out", async () => {
    db.events[0].meeting_link = "https://meet.example/secret";
    as(null);
    expect(JSON.stringify((await call(explore.GET)).data)).not.toContain(
      "meet.example"
    );
  });

  it("puts registered events and suggestions in the right place", async () => {
    attend(ASHA);
    as(ASHA);
    const a = (await call(dashboard.GET)).data;
    expect(a.registered.map((e: { id: string }) => e.id)).toEqual([EVENT]);
    expect(a.suggested).toEqual([]);
    expect(a.summary).toMatchObject({ registered: 1, attended: 1 });
    as(RAVI);
    const r = (await call(dashboard.GET)).data;
    expect(r.registered).toEqual([]);
    expect(r.suggested.map((e: { id: string }) => e.id)).toEqual([EVENT]);
    // Shown as a suggestion, so not again under "More on campus".
    expect(r.upcoming.map((e: { id: string }) => e.id)).not.toContain(EVENT);
  });
});

describe("profile", () => {
  const save = (first_name: string | null, last_name: string | null) =>
    call(meRoute.PATCH, { body: { first_name, last_name } });

  it("shows the saved name across the app", async () => {
    as(ASHA);
    expect((await save("Asha", "Rao")).status).toBe(200);
    expect((await call(dashboard.GET)).data.student.name).toBe("Asha Rao");
    // Clearing the form never leaves the account without a name.
    await save(null, null);
    expect((await call(dashboard.GET)).data.student.name).toBe("Asha Rao");
  });

  it("leaves a club's own name alone", async () => {
    as(CLUB);
    await save("Someone", "Else");
    expect(db.users.find((u) => u.id === CLUB.id)?.full_name).toBe("Code");
  });
});

describe("registration", () => {
  const registerRpc = (already = false) => {
    rpcs.register_for_event = (a) => {
      const row = {
        id: uid(21),
        event_id: a.p_event_id,
        email: a.p_email,
        pass_type: "general",
        registration_status: "approved",
        registration_date: days(0),
        ticket_id: null,
      };
      if (!already) db.event_participants.push({ ...row });
      return [{ ...row, already_registered: already }];
    };
  };

  it("confirms once by notification and shows up for student and club", async () => {
    registerRpc();
    as(RAVI);
    const res = await call(registration.POST, { id: EVENT, body: {} });
    expect(res.status).toBe(201);
    expect(inbox(RAVI, "registration")).toHaveLength(1);
    const mine = (await call(registrations.GET)).data.registrations;
    expect(mine[0]).toMatchObject({ status: "confirmed", event_id: EVENT });
    as(CLUB);
    const seen = await call(data.POST, {
      body: {
        table: "event_participants",
        action: "select",
        columns: "id,email,event_id",
        filters: [{ op: "eq", column: "event_id", value: EVENT }],
      },
    });
    expect(seen.data.map((r: { email: string }) => r.email)).toContain(
      RAVI.email
    );
  });

  it("registering again sends nothing new", async () => {
    registerRpc(true);
    as(RAVI);
    expect(
      (await call(registration.POST, { id: EVENT, body: {} })).status
    ).toBe(200);
    expect(inbox(RAVI)).toHaveLength(0);
  });

  it("students only see their own registrations", async () => {
    as(RAVI);
    expect((await call(registrations.GET)).data.registrations).toEqual([]);
  });

  it("the club's cancellation rule is enforced, not just shown", async () => {
    rpcs.cancel_event_registration = vi.fn(() => true);
    as(CLUB);
    const rule = {
      allow_cancellation: false,
      cancellation_closes_at: null,
      anonymous_feedback: true,
    };
    expect((await call(options.PATCH, { id: EVENT, body: rule })).status).toBe(
      200
    );
    as(ASHA);
    const mine = (await call(registrations.GET)).data.registrations[0];
    expect(mine.cancellation.ok).toBe(false);
    expect((await call(registration.DELETE, { id: EVENT })).status).toBe(409);
    expect(rpcs.cancel_event_registration).not.toHaveBeenCalled();

    db.events[0].allow_cancellation = true;
    expect((await call(registration.DELETE, { id: EVENT })).status).toBe(200);
    expect(rpcs.cancel_event_registration).toHaveBeenCalledOnce();
  });

  it("no cancelling after check-in", async () => {
    rpcs.cancel_event_registration = vi.fn(() => true);
    attend(ASHA, EVENT);
    as(ASHA);
    expect((await call(registration.DELETE, { id: EVENT })).status).toBe(409);
  });

  it("another club can't change the rules", async () => {
    as(OTHER_CLUB);
    const body = {
      allow_cancellation: false,
      cancellation_closes_at: null,
      anonymous_feedback: true,
    };
    expect((await call(options.PATCH, { id: EVENT, body })).status).toBe(403);
    expect(db.events[0].allow_cancellation).toBe(true);
  });

  it("tells the student when the club decides", async () => {
    as(CLUB);
    const res = await call(data.POST, {
      body: {
        table: "event_participants",
        action: "update",
        values: { registration_status: "rejected" },
        filters: [{ op: "eq", column: "id", value: REG }],
      },
    });
    expect(res.status).toBe(200);
    expect(inbox(ASHA, "registration")[0].title).toMatch(/not accepted/);
  });
});

describe("check-in", () => {
  it("pass → organizer scan → attendance, once, and the student sees it", async () => {
    as(ASHA);
    const pass = (await call(checkinPass.GET, { id: EVENT })).data;
    expect(pass.checked_in_at).toBeNull();

    // The student can't check themselves in, nor can another club.
    for (const who of [ASHA, OTHER_CLUB]) {
      as(who);
      const r = await call(checkin.POST, {
        id: EVENT,
        body: { token: pass.token },
      });
      expect(r.status).toBe(403);
    }
    expect(db.event_attendance).toHaveLength(0);

    as(CLUB);
    const scan = () =>
      call(checkin.POST, { id: EVENT, body: { token: pass.token } });
    expect((await scan()).status).toBe(201);
    expect((await scan()).status).toBe(409);
    expect(db.event_attendance).toHaveLength(1);
    const bad = await call(checkin.POST, {
      id: EVENT,
      body: { token: `${pass.token.slice(0, -3)}abc` },
    });
    expect(bad.status).toBe(400);

    as(ASHA);
    expect(
      (await call(checkinPass.GET, { id: EVENT })).data.checked_in_at
    ).toBe(db.event_attendance[0].created_at);
    expect(inbox(ASHA, "checkin")).toHaveLength(1);
    expect((await call(activity.GET)).data.attended[0].name).toBe(
      "AI Workshop"
    );
  });
});

describe("event changes", () => {
  it("an admin's venue change reaches registered students only", async () => {
    as(ADMIN);
    const res = await call(adminEvent.PATCH, {
      id: EVENT,
      body: { venue: "Block C" },
    });
    expect(res.status).toBe(200);
    expect(inbox(ASHA, "event_change")[0].body).toContain("Block C");
    expect(inbox(RAVI)).toHaveLength(0);
  });

  it("a change made while sent back is announced at re-approval", async () => {
    as(ADMIN);
    await call(review.POST, {
      id: EVENT,
      body: { action: "request_changes", feedback: "Pick a bigger hall" },
    });
    db.events[0].venue = "Auditorium"; // the club edits
    expect(inbox(ASHA, "event_change")).toHaveLength(0);
    db.events[0].status = "pending_approval";
    await call(review.POST, { id: EVENT, body: { action: "approve" } });
    expect(inbox(ASHA, "event_change")[0].body).toContain("Auditorium");
    expect(db.events[0].approved_details).toBeNull();
  });

  it("approval shows the event to everyone and tells followers", async () => {
    as(ASHA);
    await call(follow.POST, { id: CLUB.id, body: {} });
    db.events[2].status = "pending_approval";
    as(ADMIN);
    await call(review.POST, { id: DRAFT, body: { action: "approve" } });
    expect(inbox(ASHA, "new_event")).toHaveLength(1);
    expect(inbox(RAVI, "new_event")).toHaveLength(0);
    as(RAVI);
    const names = (await call(explore.GET)).data.events.map(
      (e: { name: string }) => e.name
    );
    expect(names).toContain("Secret plan");
  });

  it("cancelling reaches registered students as a notice", async () => {
    as(ADMIN);
    await call(review.POST, {
      id: EVENT,
      body: { action: "cancel", feedback: "Speaker is ill" },
    });
    as(ASHA);
    const list = (await call(announcements.GET)).data.announcements;
    expect(JSON.stringify(list)).toContain("is cancelled");
    as(RAVI);
    expect((await call(announcements.GET)).data.announcements).toEqual([]);
  });
});

describe("clubs", () => {
  it("followers get the club's notices; others don't", async () => {
    as(CLUB);
    await call(announcements.POST, {
      body: { title: "Weekly meet", body: "Friday 4 pm in Lab 2" },
    });
    as(RAVI);
    expect((await call(announcements.GET)).data.announcements).toHaveLength(0);
    await call(follow.POST, { id: CLUB.id, body: {} });
    await call(follow.POST, { id: CLUB.id, body: {} });
    expect(db.club_follows).toHaveLength(1);
    expect((await call(announcements.GET)).data.announcements).toHaveLength(1);
    await call(follow.DELETE, { id: CLUB.id });
    expect(db.club_follows).toHaveLength(0);
  });

  it("recruit → apply → accept → member", async () => {
    as(RAVI);
    await call(follow.POST, { id: CLUB.id, body: {} });
    const message = "I build robots and want to learn more.";
    expect(
      (await call(apply.POST, { id: CLUB.id, body: { message } })).status
    ).toBe(409); // not recruiting until the club opens applications
    expect((await call(apply.GET, { id: CLUB.id })).data).toMatchObject({
      mode: "closed",
      open: false,
    });

    as(CLUB);
    // Instant joining no longer exists.
    expect(
      (await call(recruitment.PATCH, { body: { join_mode: "open" } })).status
    ).toBe(400);
    await call(recruitment.PATCH, { body: { join_mode: "apply" } });
    expect(inbox(RAVI, "recruitment")).toHaveLength(1);

    as(RAVI);
    expect(membership).not.toHaveProperty("POST");
    expect(
      (await call(apply.POST, { id: CLUB.id, body: { message: "hi" } })).status
    ).toBe(400);
    expect(
      (await call(apply.POST, { id: CLUB.id, body: { message } })).status
    ).toBe(201);
    expect(
      (await call(apply.POST, { id: CLUB.id, body: { message } })).status
    ).toBe(409);

    const id = db.club_applications[0].id;
    const body = { id, status: "accepted" };
    as(OTHER_CLUB);
    expect((await call(applications.PATCH, { body })).status).toBe(404);
    as(RAVI);
    expect((await call(applications.PATCH, { body })).status).toBe(403);
    as(CLUB);
    expect((await call(applications.PATCH, { body })).status).toBe(200);
    expect((await call(applications.PATCH, { body })).status).toBe(409);
    expect(db.club_members).toMatchObject([
      { user_id: RAVI.id, club_id: CLUB.id, status: "active" },
    ]);
    as(RAVI);
    expect(
      (await call(apply.GET, { id: CLUB.id })).data.application.status
    ).toBe("accepted");
    expect((await call(activity.GET)).data.clubs[0].name).toBe("CODE Club");
  });
});

describe("teams by invitation", () => {
  const TEAM = uid(50);
  beforeEach(() => {
    Object.assign(db.events[0], {
      participation: "team",
      team_min: 2,
      team_max: 2,
    });
    db.event_teams = [
      {
        id: TEAM,
        event_id: EVENT,
        name: "Alpha",
        invite_code: "A1B2C3",
        leader_email: ASHA.email,
      },
    ];
    db.event_team_members = [
      { id: uid(51), team_id: TEAM, event_id: EVENT, email: ASHA.email },
    ];
    rpcs.team_join = (a) => {
      expect(a.p_code).toBe("A1B2C3");
      db.event_team_members.push({
        id: uid(52),
        team_id: TEAM,
        event_id: EVENT,
        email: a.p_email,
      });
      return TEAM;
    };
  });
  const invite = (who: string) =>
    call(invites.POST, { id: EVENT, body: { who } });

  it("leader invites by roll number, student accepts", async () => {
    as(RAVI);
    expect((await invite("24R21A0501")).status).toBe(403); // not a leader
    as(ASHA);
    expect((await invite("24R21A0599")).status).toBe(404); // no account
    expect((await invite(CLUB.email)).status).toBe(404); // not a student
    expect((await invite("24r21a0502")).status).toBe(201);
    expect((await invite(RAVI.email)).status).toBe(409); // already invited
    expect(inbox(RAVI, "team_invite")).toHaveLength(1);

    const id = db.team_invites[0].id;
    // Only the invited student can answer.
    expect(
      (await call(invites.PATCH, { id: EVENT, body: { id, action: "accept" } }))
        .status
    ).toBe(404);
    as(RAVI);
    const got = (await call(invites.GET, { id: EVENT })).data.received;
    expect(got).toMatchObject([{ team_name: "Alpha", person: "Asha" }]);
    expect((await call(teams.GET)).data.invites).toMatchObject([
      { event_id: EVENT, event_name: "AI Workshop", team_name: "Alpha" },
    ]);
    expect(
      (await call(invites.PATCH, { id: EVENT, body: { id, action: "accept" } }))
        .status
    ).toBe(200);
    expect(db.team_invites[0].status).toBe("accepted");
    expect(db.event_team_members).toHaveLength(2);
    expect(inbox(ASHA, "team_invite")[0].title).toMatch(/joined Alpha/);
    as(ASHA);
    expect((await invite("24R21A0502")).status).toBe(409); // already in a team
  });

  it("a failed join leaves the invitation open", async () => {
    as(ASHA);
    await invite("24R21A0502");
    rpcs.team_join = () => {
      throw new Error("TEAM_FULL");
    };
    as(RAVI);
    const id = db.team_invites[0].id;
    const r = await call(invites.PATCH, {
      id: EVENT,
      body: { id, action: "accept" },
    });
    expect(r).toMatchObject({ status: 409 });
    expect(db.team_invites[0].status).toBe("pending");
  });
});

describe("feedback", () => {
  const body = { overall: 5, organization: 4, comments: "Great mentors" };

  it("only people who attended, once, after the event", async () => {
    as(RAVI);
    expect((await call(feedback.POST, { id: PAST, body })).status).toBe(403);
    attend(RAVI);
    attend(RAVI, EVENT);
    expect((await call(feedback.POST, { id: EVENT, body })).status).toBe(409);
    expect(
      (await call(feedback.POST, { id: PAST, body: { ...body, overall: 6 } }))
        .status
    ).toBe(400);
    expect((await call(feedback.POST, { id: PAST, body })).status).toBe(201);
    expect((await call(feedback.POST, { id: PAST, body })).status).toBe(409);
    expect(db.event_feedback).toHaveLength(1);
  });

  it("anonymous feedback gives the club no name", async () => {
    attend(RAVI);
    as(RAVI);
    await call(feedback.POST, { id: PAST, body: { ...body, anonymous: true } });
    as(CLUB);
    const r = await call(feedback.GET, { id: PAST });
    expect(r.data).toMatchObject({ count: 1, averages: { overall: 5 } });
    const text = JSON.stringify(r.data);
    expect(text).not.toContain("Ravi");
    expect(text).not.toContain(RAVI.email);
    expect(text).not.toContain(RAVI.id);
    as(OTHER_CLUB);
    expect((await call(feedback.GET, { id: PAST })).status).toBe(403);
  });

  it("anonymous can be switched off by the club", async () => {
    db.events[1].anonymous_feedback = false;
    attend(RAVI);
    as(RAVI);
    expect(
      (
        await call(feedback.POST, {
          id: PAST,
          body: { ...body, anonymous: true },
        })
      ).status
    ).toBe(400);
  });
});

describe("certificates", () => {
  it("publishing puts it in the wallet, tells the student, and it verifies", async () => {
    db.event_certificates = [
      {
        id: uid(60),
        event_id: PAST,
        club_id: CLUB.id,
        participant_email: ASHA.email,
        roll_no: "24R21A0501",
        participant_name: "Asha",
        kind: "participation",
        serial: "EMS-2026-ABCDE12345",
        status: "draft",
        revoked_at: null,
      },
    ];
    const check = () =>
      call(verify.GET, { query: "?serial=ems-2026-abcde12345" });
    as(ASHA);
    expect((await call(activity.GET)).data.certificates).toEqual([]);
    expect((await check()).status).toBe(404); // drafts don't verify
    as(CLUB);
    await call(certificates.PATCH, {
      body: { eventId: PAST, action: "publish" },
    });
    expect(inbox(ASHA, "certificate")).toHaveLength(1);
    as(ASHA);
    expect((await call(activity.GET)).data.certificates).toHaveLength(1);
    expect((await call(myCertificates.GET)).data.certificates).toHaveLength(1);
    expect((await check()).data.id).toBe(uid(60));
    expect((await call(verify.GET, { query: "?serial=x" })).status).toBe(400);
  });
});

describe("suggestions", () => {
  const body = {
    kind: "hackathon",
    title: "Green tech hackathon",
    description: "A weekend build on energy and waste for all years.",
  };
  it("student sends, only the admin decides, student hears back", async () => {
    as(ASHA);
    expect((await call(suggestions.POST, { body })).status).toBe(201);
    const id = db.event_suggestions[0].id;
    for (const who of [ASHA, CLUB]) {
      as(who);
      expect(
        (
          await call(adminSuggestions.PATCH, {
            body: { id, status: "accepted" },
          })
        ).status
      ).toBe(403);
    }
    as(ADMIN);
    expect(
      (await call(adminSuggestions.PATCH, { body: { id, status: "rejected" } }))
        .status
    ).toBe(400); // needs a reason
    await call(adminSuggestions.PATCH, {
      body: { id, status: "under_review" },
    });
    await call(adminSuggestions.PATCH, { body: { id, status: "accepted" } });
    expect(
      (
        await call(adminSuggestions.PATCH, {
          body: { id, status: "rejected", note: "Changed our mind" },
        })
      ).status
    ).toBe(409);
    as(ASHA);
    expect((await call(suggestions.GET)).data.suggestions[0].status).toBe(
      "accepted"
    );
    expect(inbox(ASHA, "suggestion")).toHaveLength(2);
    as(RAVI);
    expect((await call(suggestions.GET)).data.suggestions).toEqual([]);
  });

  it("stops at five waiting", async () => {
    as(ASHA);
    for (let i = 0; i < 5; i++) await call(suggestions.POST, { body });
    expect((await call(suggestions.POST, { body })).status).toBe(409);
  });
});

describe("notifications", () => {
  it("writes each reminder once and keeps read state per student", async () => {
    db.events[0].start_datetime = days(1);
    db.events[0].end_datetime = days(1.2);
    attend(ASHA);
    as(ASHA);
    const first = (await call(notifications.GET)).data;
    const kinds = first.notifications.map((n: { kind: string }) => n.kind);
    expect(kinds.sort()).toEqual(["feedback", "reminder"]);
    expect((await call(notifications.GET)).data.unread).toBe(2);

    // Another student can't touch them.
    const ids = [first.notifications[0].id];
    as(RAVI);
    await call(notifications.PATCH, { body: { ids, read: true } });
    as(ASHA);
    expect((await call(notifications.GET)).data.unread).toBe(2);
    expect(
      (await call(notifications.PATCH, { body: { ids, read: true } })).data
        .unread
    ).toBe(1);
    expect((await call(notifications.GET, { query: "?count=1" })).data).toEqual(
      {
        unread: 1,
      }
    );
  });

  it("followers hear that registration is closing", async () => {
    db.events[0].registration_closes_at = days(1);
    as(RAVI);
    expect((await call(notifications.GET)).data.notifications).toEqual([]);
    await call(follow.POST, { id: CLUB.id, body: {} });
    expect((await call(notifications.GET)).data.notifications).toMatchObject([
      { kind: "deadline" },
    ]);
  });
});

describe("activity profile", () => {
  it("collects attendance, awards, volunteering and leadership", async () => {
    attend(ASHA);
    db.event_winners = [
      { event_id: PAST, position: 1, prize: "Trophy", roll_no: "24R21A0501" },
    ];
    db.club_members = [
      {
        id: uid(70),
        club_id: CLUB.id,
        user_id: ASHA.id,
        role: "president",
        status: "active",
      },
    ];
    as(ASHA);
    expect(
      (
        await call(volunteers.POST, {
          id: PAST,
          body: { roll_no: "24R21A0501" },
        })
      ).status
    ).toBe(403); // can't add yourself
    as(CLUB);
    const add = (roll_no: string) =>
      call(volunteers.POST, { id: PAST, body: { roll_no, duty: "Stage" } });
    expect((await add("24r21a0501")).status).toBe(201);
    expect((await add("24R21A0501")).status).toBe(409);

    as(ASHA);
    const p = (await call(activity.GET)).data;
    expect(p.competitions).toHaveLength(1);
    expect(p.awards[0]).toMatchObject({ position: "1", prize: "Trophy" });
    expect(p.volunteering[0].duty).toBe("Stage");
    expect(p.leadership[0].title).toBe("President");

    // Results the admin hasn't published don't count.
    db.events[1].results_status = "submitted";
    expect((await call(activity.GET)).data.awards).toEqual([]);
  });
});
