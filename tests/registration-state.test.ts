/**
 * tests/registration-state.test.ts
 *
 * Every card from the Figma "Registration state examples", as data.
 */

import { describe, it, expect } from "vitest";
import {
  registrationState,
  type StateInput,
} from "@/components/student/registration-state";

const base: StateInput = {
  team: false,
  busy: false,
  actionError: null,
  reg: null,
  ended: false,
  open: true,
  signedIn: true,
  blocked: null,
  full: false,
  price: 0,
  isPaid: false,
  teamBlock: null,
  loginHref: "/login/student?callbackUrl=%2Fevents%2F1",
};
const s = (o: Partial<StateInput> = {}) => registrationState({ ...base, ...o });

describe("registrationState", () => {
  it("Open · Free", () => {
    const c = s();
    expect(c).toMatchObject({
      key: "open",
      title: "Open · Free",
      pill: "FREE",
      text: "No registration fee.",
      action: { kind: "register", label: "Register · Free" },
    });
  });

  it("Open with a price", () => {
    const c = s({ price: 900, isPaid: true });
    expect(c.title).toBe("Open · ₹900");
    expect(c.pill).toBe("PAID");
    expect(c.action).toMatchObject({ label: "Register · ₹900" });
  });

  it("Already registered, with a link and cancel", () => {
    const c = s({ reg: { registration_status: "approved" } });
    expect(c).toMatchObject({
      key: "registered",
      title: "You're registered",
      pill: "CONFIRMED",
      canCancel: true,
      action: { kind: "link", label: "View booking →", href: "/bookings" },
    });
  });

  it("pending, waitlisted and declined registrations", () => {
    expect(s({ reg: { registration_status: "pending" } }).key).toBe("pending");
    expect(
      s({ reg: { pass_type: "waitlist", registration_status: "approved" } }).key
    ).toBe("waitlisted");
    const d = s({ reg: { registration_status: "rejected" } });
    expect(d.key).toBe("declined");
    expect(d.textTone).toBe("err");
  });

  it("keeps the registration and carries the error when a cancel fails", () => {
    const c = s({
      reg: { registration_status: "approved" },
      actionError: "Could not cancel",
    });
    expect(c).toMatchObject({
      key: "registered",
      canCancel: true,
      error: "Could not cancel",
    });
    // …and no error when nothing failed.
    expect(
      s({ reg: { registration_status: "approved" } }).error
    ).toBeUndefined();
    expect(
      s({ reg: { registration_status: "approved" }, actionError: "" }).error
    ).toBeUndefined();
  });

  it("words the loading card for a cancel as a cancel", () => {
    const reg = { registration_status: "approved" };
    const registering = s({ busy: true });
    expect(registering.action).toMatchObject({ label: "Registering…" });
    expect(registering.text).toMatch(/seat is reserved/);
    const cancelling = s({ reg, busy: true, cancelling: true });
    expect(cancelling.key).toBe("loading");
    expect(cancelling.action).toMatchObject({
      label: "Cancelling…",
      spinner: true,
    });
    expect(cancelling.text).toMatch(/cancelled/);
  });

  it("can't cancel once the event is over, or on team events", () => {
    const reg = { registration_status: "approved" };
    expect(s({ reg, ended: true }).canCancel).toBe(false);
    expect(s({ reg, team: true }).canCancel).toBe(false);
  });

  it("Registration closed", () => {
    const c = s({ blocked: { code: "closed", reason: "x" } });
    expect(c).toMatchObject({
      key: "closed",
      pill: "CLOSED",
      action: { kind: "disabled" },
    });
  });

  it("Sold out; a waitlist button only when the app offers one", () => {
    const blocked = s({ blocked: { code: "full", reason: "x" } });
    expect(blocked).toMatchObject({ key: "soldout", pill: "0 SEATS" });
    // Hard-blocked as full: no waitlist button (same as before).
    expect(blocked.action).toMatchObject({ kind: "disabled" });
    expect(s({ full: true }).action).toMatchObject({
      kind: "register",
      label: "Join waitlist",
    });
  });

  it("Not signed in returns to this event", () => {
    const c = s({ signedIn: false });
    expect(c).toMatchObject({
      key: "signin",
      text: "Returns to this event after sign-in.",
      action: {
        kind: "link",
        label: "Sign in to register",
        href: base.loginHref,
      },
    });
  });

  it("Loading wins over everything else", () => {
    const c = s({ busy: true, actionError: "boom", signedIn: false });
    expect(c.key).toBe("loading");
    expect(c.action).toMatchObject({
      kind: "disabled",
      label: "Registering…",
      spinner: true,
    });
  });

  it("Registration error offers a retry with the price", () => {
    const c = s({ actionError: "Seat taken", price: 900 });
    expect(c).toMatchObject({
      key: "error",
      pill: "RETRY",
      text: "Seat taken",
      textTone: "err",
      action: { kind: "register", label: "Try again · ₹900" },
    });
  });

  it("closed and not-yet-open events", () => {
    expect(s({ open: false, ended: true }).key).toBe("ended");
    expect(s({ open: false }).key).toBe("soon");
  });

  it("team events send people to the team panel", () => {
    expect(s({ team: true }).action).toMatchObject({ kind: "team" });
    expect(s({ team: true, teamBlock: "Not eligible" }).key).toBe("blocked");
    expect(s({ team: true, signedIn: false }).key).toBe("signin");
  });

  it("ineligible students see the reason", () => {
    const c = s({ blocked: { code: "branch", reason: "CSE only" } });
    expect(c).toMatchObject({ key: "blocked", text: "CSE only" });
  });
});
