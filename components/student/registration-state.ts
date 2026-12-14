/**
 * Which registration card the event page shows, as plain data.
 * Mirrors the Figma "Registration state examples": Open · Free, Already
 * registered, Registration closed, Sold out, Not signed in, Loading,
 * Registration error. Pure so every state can be tested without rendering.
 */

export type PillTone = "brand" | "ok" | "warn" | "err";
export type ActionTone = "primary" | "ok" | "muted" | "soft";

export type CardAction =
  | { kind: "register"; label: string; tone: ActionTone }
  | { kind: "team"; label: string; tone: ActionTone }
  | { kind: "link"; label: string; href: string; tone: ActionTone }
  | { kind: "disabled"; label: string; tone: ActionTone; spinner?: boolean };

export type CardState = {
  key:
    | "open"
    | "registered"
    | "pending"
    | "waitlisted"
    | "declined"
    | "closed"
    | "ended"
    | "soon"
    | "soldout"
    | "signin"
    | "loading"
    | "error"
    | "blocked"
    | "team";
  title: string;
  pill: string;
  pillTone: PillTone;
  text: string;
  textTone?: "err";
  action: CardAction;
  /** Registered, not team, not over: the card also offers Cancel. */
  canCancel?: boolean;
  /**
   * An action on the registration failed (a cancel that did not go through).
   * The card stays as it is; the page shows this next to it.
   */
  error?: string;
};

export type StateInput = {
  team: boolean;
  busy: boolean;
  /** The busy action is a cancel, not a registration. */
  cancelling?: boolean;
  actionError: string | null;
  /** The user's registration, if any. */
  reg: {
    pass_type?: string | null;
    registration_status?: string | null;
  } | null;
  ended: boolean;
  open: boolean;
  signedIn: boolean;
  blocked: { code: string; reason: string } | null;
  /** Seats are gone (waitlist may still be offered). */
  full: boolean;
  /** Whole rupees; 0 or null is free. */
  price: number | null;
  isPaid: boolean;
  /** Team events: reason the user can't register as a team, if any. */
  teamBlock: string | null;
  /** Where to send a signed-out visitor to log in. */
  loginHref: string;
};

const inr = (n: number) =>
  `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

const priceLabel = (price: number | null) => (price ? inr(price) : "Free");

export function registrationState(i: StateInput): CardState {
  if (i.busy)
    return {
      key: "loading",
      title: "Loading",
      pill: "IN PROGRESS",
      pillTone: "brand",
      text: i.cancelling
        ? "Please wait while your registration is cancelled."
        : "Please wait while your seat is reserved.",
      action: {
        kind: "disabled",
        label: i.cancelling ? "Cancelling…" : "Registering…",
        tone: "muted",
        spinner: true,
      },
    };

  if (i.reg) {
    const status = i.reg.registration_status;
    const base = {
      action: {
        kind: "link",
        label: "View booking →",
        href: "/bookings",
        tone: "ok",
      } as const,
      canCancel: !i.team && !i.ended,
      // A cancel that failed leaves the registration as it was.
      error: i.actionError || undefined,
    };
    if (i.reg.pass_type === "waitlist")
      return {
        ...base,
        key: "waitlisted",
        title: "You're on the waitlist",
        pill: "WAITLIST",
        pillTone: "warn",
        text: "The club will tell you if a seat opens.",
      };
    if (status === "pending")
      return {
        ...base,
        key: "pending",
        title: "Seat reserved",
        pill: "PENDING",
        pillTone: "warn",
        text: i.isPaid
          ? "The club confirms once payment is received."
          : "Waiting for the club to confirm.",
      };
    if (status === "rejected")
      return {
        ...base,
        key: "declined",
        title: "Registration declined",
        pill: "DECLINED",
        pillTone: "err",
        text: "The club declined this registration.",
        textTone: "err",
      };
    return {
      ...base,
      key: "registered",
      title: "You're registered",
      pill: "CONFIRMED",
      pillTone: "ok",
      text: "Your seat is confirmed.",
    };
  }

  if (i.actionError)
    return {
      key: "error",
      title: "Registration error",
      pill: "RETRY",
      pillTone: "err",
      text: i.actionError || "Registration couldn't be completed.",
      textTone: "err",
      action: {
        kind: "register",
        label: `Try again · ${priceLabel(i.price)}`,
        tone: "primary",
      },
    };

  if (i.team) {
    if (i.ended) return ended();
    if (!i.signedIn) return signin(i.loginHref);
    if (i.teamBlock)
      return {
        key: "blocked",
        title: "Can't register",
        pill: "BLOCKED",
        pillTone: "warn",
        text: i.teamBlock,
        action: { kind: "disabled", label: "Not available", tone: "muted" },
      };
    return {
      key: "team",
      title: "Team event",
      pill: "TEAMS",
      pillTone: "brand",
      text: "Create a team or join one below.",
      action: { kind: "team", label: "Register as a team", tone: "primary" },
    };
  }

  if (!i.open) return i.ended ? ended() : soon();

  if (!i.signedIn && (!i.blocked || i.blocked.code === "no_roll"))
    return signin(i.loginHref);

  if (i.blocked) {
    switch (i.blocked.code) {
      case "full":
        return soldOut(i, "Sold out");
      case "closed":
        return {
          key: "closed",
          title: "Registration closed",
          pill: "CLOSED",
          pillTone: "warn",
          text: "The registration deadline has passed.",
          action: {
            kind: "disabled",
            label: "Registration closed",
            tone: "muted",
          },
        };
      case "not_open_yet":
        return soon();
      case "not_student":
        return blocked("Students only", "STUDENTS", i.blocked.reason);
      default:
        return blocked("Not eligible", "INELIGIBLE", i.blocked.reason);
    }
  }

  if (i.full) return soldOut(i, "Join waitlist");

  const free = !i.price;
  return {
    key: "open",
    title: `Open · ${priceLabel(i.price)}`,
    pill: free ? "FREE" : "PAID",
    pillTone: "brand",
    text: free ? "No registration fee." : `Registration fee ${inr(i.price!)}.`,
    action: {
      kind: "register",
      label: `Register · ${priceLabel(i.price)}`,
      tone: "primary",
    },
  };
}

function signin(href: string): CardState {
  return {
    key: "signin",
    title: "Not signed in",
    pill: "SIGN-IN",
    pillTone: "brand",
    text: "Returns to this event after sign-in.",
    action: {
      kind: "link",
      label: "Sign in to register",
      href,
      tone: "primary",
    },
  };
}

function ended(): CardState {
  return {
    key: "ended",
    title: "Event ended",
    pill: "ENDED",
    pillTone: "warn",
    text: "This event has already taken place.",
    action: { kind: "disabled", label: "Event has ended", tone: "muted" },
  };
}

function soon(): CardState {
  return {
    key: "soon",
    title: "Opens soon",
    pill: "SOON",
    pillTone: "warn",
    text: "Registration is not open yet.",
    action: {
      kind: "disabled",
      label: "Registration not open yet",
      tone: "muted",
    },
  };
}

function blocked(title: string, pill: string, text: string): CardState {
  return {
    key: "blocked",
    title,
    pill,
    pillTone: "warn",
    text,
    action: { kind: "disabled", label: title, tone: "muted" },
  };
}

/** Seats are gone. A waitlist, when offered, is still a real button. */
function soldOut(i: StateInput, label: string): CardState {
  const waitlist = label === "Join waitlist";
  return {
    key: "soldout",
    title: "Sold out",
    pill: "0 SEATS",
    pillTone: "warn",
    text: waitlist
      ? "All seats are booked. Join the waitlist in case one opens."
      : "All seats have been booked.",
    action: waitlist
      ? { kind: "register", label, tone: "primary" }
      : { kind: "disabled", label: "Sold out", tone: "muted" },
  };
}
