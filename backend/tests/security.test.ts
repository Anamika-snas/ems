/** The locks in lib/security and server/. */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  addressOf,
  loginBlocked,
  loginFailed,
  loginSucceeded,
} from "@/lib/security/login-limit";
import { isTrustedOrigin } from "@/lib/security/origin";
import {
  isPublicRead,
  namesPrivateColumn,
  withoutPrivate,
} from "@/lib/security/public-read";
import { joinLink } from "@/lib/events/join-link";
import { cacheKey, isPublicPath, PublicCache } from "@/server/public-cache.mjs";
import { RateLimiter } from "@/server/rate-limit.mjs";

describe("login limit", () => {
  it("blocks the 9th try for an account from one address, for 15 minutes", () => {
    const t = 1_000_000;
    for (let i = 0; i < 8; i++) {
      expect(loginBlocked("a@x", "1.1.1.1", t)).toBe(false);
      loginFailed("a@x", "1.1.1.1", t);
    }
    expect(loginBlocked("a@x", "1.1.1.1", t)).toBe(true);
    // Others on the same campus address, and the owner elsewhere, still can.
    expect(loginBlocked("b@x", "1.1.1.1", t)).toBe(false);
    expect(loginBlocked("a@x", "2.2.2.2", t)).toBe(false);
    expect(loginBlocked("a@x", "1.1.1.1", t + 15 * 60_000 + 1)).toBe(false);
  });
  it("blocks guessing one account from many addresses", () => {
    for (let i = 0; i < 50; i++) loginFailed("c@x", `10.0.0.${i}`);
    expect(loginBlocked("c@x", "9.9.9.9")).toBe(true);
  });
  it("starts over after a correct password", () => {
    for (let i = 0; i < 7; i++) loginFailed("d@x", "1.1.1.1");
    loginSucceeded("d@x", "1.1.1.1");
    loginFailed("d@x", "1.1.1.1");
    expect(loginBlocked("d@x", "1.1.1.1")).toBe(false);
  });
  it("uses the address our own proxy added, not one the caller typed", () => {
    expect(addressOf({ "x-forwarded-for": "6.6.6.6, 1.2.3.4" })).toBe(
      "1.2.3.4"
    );
    expect(addressOf(undefined)).toBe("unknown");
  });
});

describe("cross-site requests", () => {
  beforeEach(() => vi.stubEnv("NEXTAUTH_URL", "https://ems.example.com"));
  afterEach(() => vi.unstubAllEnvs());
  const from = (h: Record<string, string>) => isTrustedOrigin(new Headers(h));
  it("allows our own site only", () => {
    expect(from({ origin: "https://ems.example.com", host: "127.0.0.1" })).toBe(
      true
    );
    expect(
      from({
        origin: "http://localhost:3000",
        "x-forwarded-host": "localhost:3000",
      })
    ).toBe(true);
    expect(
      from({ origin: "https://evil.example", host: "ems.example.com" })
    ).toBe(false);
    expect(from({ origin: "null", host: "ems.example.com" })).toBe(false);
    expect(from({ origin: "https://ems.example.com.evil.io", host: "x" })).toBe(
      false
    );
    expect(from({ "sec-fetch-site": "cross-site" })).toBe(false);
  });
});

describe("public reads through /sb", () => {
  const ok = (m: string, p: string) => isPublicRead(m, p.split("/"));
  it("lets public tables and files be read", () => {
    expect(ok("GET", "rest/v1/events")).toBe(true);
    expect(ok("HEAD", "rest/v1/clubs")).toBe(true);
    expect(ok("GET", "storage/v1/object/public/event-assets/a.png")).toBe(true);
    expect(ok("POST", "storage/v1/object/list/event-assets")).toBe(true);
  });
  it.each([
    ["GET", "rest/v1/users"],
    ["GET", "rest/v1/registrations"],
    ["GET", "rest/v1/"],
    ["GET", "rest/v1"],
    ["POST", "rest/v1/events"],
    ["PATCH", "rest/v1/events"],
    ["DELETE", "rest/v1/clubs"],
    ["POST", "rest/v1/rpc/anything"],
    ["GET", "auth/v1/admin/users"],
    ["POST", "auth/v1/signup"],
    ["GET", "rest/v1/../users"],
    ["GET", "storage/v1/object/public/../sign/x/y"],
    ["POST", "storage/v1/object/event-assets/x.png"],
    ["DELETE", "storage/v1/object/event-assets/x.png"],
    ["POST", "storage/v1/object/list/event-reports"],
    ["GET", "storage/v1/object/authenticated/event-reports/x"],
  ])("refuses %s %s", (m, p) => expect(ok(m, p)).toBe(false));
});

describe("private event columns", () => {
  const q = (s: string) => namesPrivateColumn(new URLSearchParams(s));
  it("refuses a query that names one, however it is written", () => {
    expect(q("select=*,clubs(name)&status=eq.approved")).toBe(false);
    expect(q("select=id,meeting_link")).toBe(true);
    expect(q("select=x:meeting_link")).toBe(true);
    expect(q("select=id&meeting_link=like.https*")).toBe(true);
    expect(q("order=estimated_budget.desc")).toBe(true);
    expect(q("or=(review_feedback.like.*a*,id.is.null)")).toBe(true);
    expect(q("select=%6deeting_link")).toBe(true);
    expect(q('select="meeting\\_link"')).toBe(true);
    expect(q("select=*,events(meeting_link)")).toBe(true);
  });
  it("takes them out of replies, embedded rows too", () => {
    const e = { id: 1, meeting_link: "x", estimated_budget: 5, name: "E" };
    expect(withoutPrivate([e, { id: 2, events: [e] }])).toEqual([
      { id: 1, name: "E" },
      { id: 2, events: [{ id: 1, name: "E" }] },
    ]);
  });
});

describe("join link", () => {
  const ev = {
    status: "approved",
    event_mode: "online",
    meeting_link: "https://meet.example/x",
  };
  const reg = { registration_status: "approved", pass_type: "general" };
  it("is for confirmed registrants only", () => {
    expect(joinLink(ev, reg)).toBe(ev.meeting_link);
    expect(joinLink(ev, null)).toBeNull();
    expect(joinLink(ev, { ...reg, pass_type: "waitlist" })).toBeNull();
    expect(joinLink(ev, { ...reg, registration_status: "pending" })).toBeNull();
    expect(joinLink({ ...ev, status: "cancelled" }, reg)).toBeNull();
    expect(joinLink({ ...ev, meeting_link: "javascript:x" }, reg)).toBeNull();
  });
});

describe("load balancer cache and limits", () => {
  const reply = (n: number, headers = {}) => ({
    status: 200,
    headers,
    body: Buffer.from(String(n)),
  });
  it("only ever keeps public lists", () => {
    expect(isPublicPath("/sb/rest/v1/events")).toBe(true);
    expect(isPublicPath("/api/clubs/summary")).toBe(true);
    for (const p of [
      "/api/me",
      "/api/data",
      "/api/auth/session",
      "/api/clubs/x/membership",
    ])
      expect(isPublicPath(p)).toBe(false);
  });
  it("reads once for many callers and forgets on a change", async () => {
    const cache = new PublicCache(10);
    const load = vi.fn(async () => reply(1));
    await Promise.all(Array.from({ length: 500 }, () => cache.get("k", load)));
    await cache.get("k", load);
    expect(load).toHaveBeenCalledTimes(1);
    cache.clear();
    await cache.get("k", load);
    expect(load).toHaveBeenCalledTimes(2);
  });
  it("doesn't keep a read that a change overtook, or a reply with a cookie", async () => {
    const cache = new PublicCache(10);
    let done: (r: unknown) => void = () => {};
    const slow = cache.get(
      "k",
      () => new Promise((ok) => (done = ok)) as never
    );
    cache.clear();
    done(reply(1));
    await slow;
    const again = vi.fn(async () => reply(2, { "set-cookie": "x=1" }));
    await cache.get("k", again);
    await cache.get("k", again);
    expect(again).toHaveBeenCalledTimes(2);
  });
  it("treats the same minute as the same question", () => {
    const key = (s: string) =>
      cacheKey({
        url: `/sb/rest/v1/events?or=(publish_at.is.null,publish_at.lte.2026-12-30T10:00:${s}Z)`,
        headers: {},
      });
    expect(key("01.123")).toBe(key("59.9"));
  });
  it("stops counting a caller once the window has passed", () => {
    const limit = new RateLimiter(2, 1000);
    expect([
      limit.allow("a", 0),
      limit.allow("a", 1),
      limit.allow("a", 2),
    ]).toEqual([true, true, false]);
    expect(limit.allow("b", 2)).toBe(true);
    expect(limit.allow("a", 1001)).toBe(true);
  });
});
