import { liveFilter } from "@/lib/events/visibility";
import { getActor } from "@/lib/auth/actor";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import {
  Bricolage_Grotesque,
  Inter,
  JetBrains_Mono,
  Outfit,
} from "next/font/google";
import { getServerSession } from "next-auth";
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  GraduationCap,
  Sparkles,
} from "lucide-react";
import "@/components/discover/discover.css";
import "./landing.css";
import logger from "@/lib/logger";
import { createClient } from "@/lib/supabase/server";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { StarMark } from "@/components/landing/HeroStar";
import { HeroRocket } from "@/components/landing/HeroRocket";
import { LaunchExplore } from "@/components/landing/LaunchExplore";
import { HeroBackdrop } from "@/components/landing/HeroBackdrop";
import { DiscoverEventCard } from "@/components/discover/DiscoverEventCard";
import {
  EVENT_FIELDS,
  toDiscoverEvents,
  type DiscoverEvent,
} from "@/components/discover/types";

const inter = Inter({ subsets: ["latin"], variable: "--font-dz" });
const display = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-lp-display",
});
// Geometric face for the hero, close to the reference art.
const hero = Outfit({
  subsets: ["latin"],
  weight: "variable",
  variable: "--font-lp-hero",
});
const mono = JetBrains_Mono({
  subsets: ["latin"],
  weight: "variable",
  variable: "--font-lp-mono",
});

export const metadata = {
  title: "EMS.MLRIT — Campus events at MLR Institute of Technology",
  description:
    "Discover workshops, hackathons, fests and club events at MLRIT. Register, track your bookings and never miss what's on.",
};

// Counts and the event preview are cached briefly; the page stays static-fast.
export const revalidate = 300;

/** What each role gets. Mirrors the per-role sidebar menus. */
const ROLES = [
  {
    icon: GraduationCap,
    who: "Students",
    title: "Find it, book it, show up.",
    points: [
      "One feed for every club",
      "Passes in My bookings",
      "Updates when plans change",
    ],
    href: "/discover",
    cta: "Browse events",
  },
  {
    icon: Building2,
    who: "Clubs",
    title: "Run events without the spreadsheet.",
    points: [
      "Create and submit events",
      "Approve participants",
      "Post-event reports",
    ],
    href: "/club",
    cta: "Club workspace",
  },
  {
    icon: BadgeCheck,
    who: "Admin",
    title: "Approve what goes live.",
    points: [
      "Review club submissions",
      "Manage the IIC calendar",
      "One source of truth",
    ],
    href: "/admin",
    cta: "Admin console",
  },
];

const STEPS = [
  {
    title: "Find",
    text: "Browse by club, category or date — or search for exactly what you want.",
  },
  {
    title: "Register",
    text: "One tap to book. Your pass lands in My bookings, ready at the door.",
  },
  {
    title: "Show up",
    text: "Show your pass at the door. The club sees you on its attendee list.",
  },
];

/** Real numbers and the next few events; null when the database is unreachable. */
async function loadOverview() {
  try {
    const supabase = await createClient();
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const [events, clubs, upcomingCount, upcoming] = await Promise.all([
      supabase
        .from("events")
        .select("id", { count: "exact", head: true })
        .eq("status", "approved")
        .or(liveFilter()),
      supabase
        .from("clubs")
        .select("id", { count: "exact", head: true })
        .eq("is_active", true),
      supabase
        .from("events")
        .select("id", { count: "exact", head: true })
        .eq("status", "approved")
        .or(liveFilter())
        .gte("start_datetime", nowIso),
      supabase
        .from("events")
        .select(EVENT_FIELDS)
        .eq("status", "approved")
        .or(liveFilter())
        .gte("start_datetime", nowIso)
        .order("start_datetime", { ascending: true })
        .limit(8),
    ]);
    const failed = [events, clubs, upcomingCount, upcoming].find(
      (r) => r.error
    );
    if (failed) {
      logger.error("[landing] overview error:", failed.error?.message);
      return null;
    }
    let shown: DiscoverEvent[] = toDiscoverEvents(upcoming.data);
    const hasUpcoming = shown.length > 0;
    // Nothing scheduled yet: show the most recent events instead, labelled so.
    if (!hasUpcoming) {
      const recent = await supabase
        .from("events")
        .select(EVENT_FIELDS)
        .eq("status", "approved")
        .or(liveFilter())
        .order("start_datetime", { ascending: false })
        .limit(8);
      shown = recent.error ? [] : toDiscoverEvents(recent.data);
    }
    return {
      eventCount: events.count ?? 0,
      clubCount: clubs.count ?? 0,
      upcomingCount: upcomingCount.count ?? 0,
      // Hero ticket: the next event, else the latest one.
      featured: shown[0] ?? null,
      ticker: [...new Set(shown.map((e) => e.name.trim()))].filter(Boolean),
      preview: shown.slice(0, 3),
      hasUpcoming,
      now,
    };
  } catch (e) {
    // Let Next's own signals (e.g. "this route reads cookies") through.
    unstable_rethrow(e);
    logger.error("[landing] overview failed:", e);
    return null;
  }
}

function Ticker({ items }: { items: string[] }) {
  // Repeat short lists so one copy is wider than the screen, then double it
  // for the seamless -50% loop.
  const base = Array.from(
    { length: Math.max(1, Math.ceil(12 / items.length)) },
    () => items
  ).flat();
  const loop = [...base, ...base];
  return (
    <div
      className="lp-marquee overflow-hidden border-y border-[var(--dz-border)] bg-[var(--dz-surface-1)] py-4"
      style={{ ["--lp-marquee-s" as string]: `${base.length * 4}s` }}
    >
      <ul className="lp-marquee-track" aria-hidden>
        {loop.map((name, i) => (
          <li
            key={i}
            className="lp-display flex shrink-0 items-center gap-6 pr-6 text-lg font-semibold text-zinc-300 sm:text-2xl"
          >
            {name}
            <Sparkles
              className="size-4 text-[var(--dz-accent)]"
              strokeWidth={1.75}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

export default async function LandingPage() {
  const [session, overview] = await Promise.all([
    getServerSession(authOptions),
    loadOverview(),
  ]);
  const signedIn = !!session?.user;
  // Each role opens its own portal.
  const actor = signedIn ? await getActor().catch(() => null) : null;
  const appHome =
    actor?.role === "club"
      ? "/club"
      : actor?.role === "admin"
        ? "/admin"
        : actor?.role === "faculty"
          ? "/faculty"
          : "/discover";

  return (
    <div
      className={`${inter.variable} ${display.variable} ${hero.variable} ${mono.variable} dz dark lp`}
    >
      {/* Top bar: brand + two actions. The app's sidebar lives inside. */}
      <header className="absolute inset-x-0 top-0 z-20">
        <div className="mx-auto flex h-16 max-w-page items-center justify-between px-4 md:px-8">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-[15px] font-semibold tracking-tight"
          >
            <StarMark className="size-8 drop-shadow-[0_0_10px_rgba(190,120,255,0.55)]" />
            <span>
              EMS<span className="text-faint">.MLRIT</span>
            </span>
          </Link>
          <nav aria-label="Get started" className="flex items-center gap-2">
            {signedIn ? (
              <Link href={appHome} className="dz-btn dz-btn--accent h-9">
                Open app
              </Link>
            ) : (
              <>
                <Link
                  href="/discover"
                  className="dz-btn h-9 px-3 text-zinc-300 hover:text-white max-sm:hidden"
                >
                  Browse events
                </Link>
                <Link href="/welcome" className="dz-btn dz-btn--ghost h-9">
                  Sign in
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main>
        {/* Hero: purple sky, dark arc, chrome rocket, wireframe range. */}
        <section className="lp-hero relative isolate flex min-h-[100svh] items-center justify-center overflow-hidden">
          <HeroBackdrop />

          <div className="lp-hero-copy relative z-10 flex flex-col items-center px-4 pb-[22svh] pt-28 text-center">
            <h1 className="lp-hero-title">
              <span className="lp-hero-line">
                <HeroRocket className="lp-hero-rocket" />
                <span
                  className="lp-word lp-chrome"
                  style={{ ["--d" as string]: 350 }}
                >
                  Welcome
                </span>{" "}
                <span
                  className="lp-word lp-chrome"
                  style={{ ["--d" as string]: 470 }}
                >
                  To
                </span>
              </span>
              <span
                className="lp-word lp-chrome lp-chrome--dim lp-hero-ems"
                style={{ ["--d" as string]: 620 }}
              >
                EMS
              </span>
            </h1>
            <p className="lp-hero-sub">Event Management System</p>
            {/* Explore launches the rocket, then opens sign-in (or the app). */}
            <LaunchExplore
              href={signedIn ? appHome : "/welcome"}
              className="lp-explore"
            >
              <span>Explore</span>
              <ArrowRight className="lp-explore-arrow" aria-hidden />
            </LaunchExplore>
            {!signedIn && (
              <Link href="/welcome" className="lp-hero-alt">
                New here? Create an account
              </Link>
            )}
          </div>
        </section>

        {overview && overview.ticker.length >= 3 && (
          <Ticker items={overview.ticker} />
        )}

        {/* One app, three roles */}
        <section
          aria-labelledby="roles-heading"
          className="mx-auto max-w-page px-4 py-20 md:px-8 md:py-28"
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="lp-mono text-xs uppercase tracking-[0.2em] text-[var(--dz-accent)]">
                Made for everyone on campus
              </p>
              <h2
                id="roles-heading"
                className="lp-display mt-3 max-w-xl text-3xl font-bold leading-tight tracking-[-0.03em] sm:text-5xl"
              >
                One app. Your view depends on who you are.
              </h2>
            </div>
            <p className="max-w-sm text-sm text-zinc-400">
              Sign in and EMS opens the right workspace for your role — no extra
              links, no clutter.
            </p>
          </div>

          <ul className="mt-10 grid gap-4 md:grid-cols-3">
            {ROLES.map(({ icon: Icon, who, title, points, href, cta }, i) => (
              <li key={who}>
                <Link
                  href={href}
                  className="dz-card lp-role group flex h-full flex-col p-6"
                >
                  <div className="flex items-center justify-between">
                    <span className="grid size-11 place-items-center rounded-xl bg-[rgba(176,108,255,0.12)] text-[var(--dz-accent)] ring-1 ring-[rgba(176,108,255,0.22)]">
                      <Icon className="size-5" strokeWidth={1.75} aria-hidden />
                    </span>
                    <span className="lp-mono text-[11px] text-zinc-500">
                      0{i + 1}
                    </span>
                  </div>
                  <p className="lp-mono mt-6 text-[11px] uppercase tracking-[0.15em] text-zinc-400">
                    {who}
                  </p>
                  <p className="lp-display mt-1.5 text-xl font-semibold leading-snug">
                    {title}
                  </p>
                  <ul className="mt-4 space-y-1.5 text-sm text-zinc-400">
                    {points.map((p) => (
                      <li key={p} className="flex gap-2">
                        <span
                          aria-hidden
                          className="mt-[0.55em] size-1 shrink-0 rounded-full bg-[var(--dz-accent)]"
                        />
                        {p}
                      </li>
                    ))}
                  </ul>
                  <span className="mt-auto flex items-center gap-1 pt-6 text-ui font-medium text-zinc-300 transition-colors group-hover:text-[var(--dz-accent)]">
                    {cta}
                    <ArrowRight
                      className="size-3.5 transition-transform group-hover:translate-x-0.5"
                      aria-hidden
                    />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {/* How it works */}
        <section
          aria-labelledby="steps-heading"
          className="border-y border-[var(--dz-border)] bg-[var(--dz-surface-1)]"
        >
          <div className="mx-auto max-w-page px-4 py-20 md:px-8">
            <h2
              id="steps-heading"
              className="lp-display text-3xl font-bold tracking-[-0.03em] sm:text-4xl"
            >
              From poster to front row.
            </h2>
            <ol className="mt-12 grid gap-10 md:grid-cols-3 md:gap-6">
              {STEPS.map(({ title, text }, i) => (
                <li key={title} className="relative flex gap-5">
                  <span
                    aria-hidden
                    className="lp-step-num text-7xl sm:text-8xl"
                  >
                    {i + 1}
                  </span>
                  <div className="pt-1">
                    <p className="lp-display text-xl font-semibold">{title}</p>
                    <p className="mt-2 max-w-xs text-sm text-zinc-400">
                      {text}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Event preview (real data only) */}
        {overview && overview.preview.length > 0 && (
          <section
            aria-labelledby="preview-heading"
            className="mx-auto max-w-page px-4 py-20 md:px-8"
          >
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2
                id="preview-heading"
                className="lp-display text-3xl font-bold tracking-[-0.03em] sm:text-4xl"
              >
                {overview.hasUpcoming ? "Coming up next" : "Recent events"}
              </h2>
              <Link
                href="/events"
                className="flex items-center gap-1 text-ui text-zinc-400 transition-colors hover:text-white"
              >
                View all events
                <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            </div>
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {overview.preview.map((e, i) => (
                <DiscoverEventCard
                  key={e.id}
                  event={e}
                  index={i}
                  now={overview.now}
                />
              ))}
            </div>
          </section>
        )}

        {/* Organizer call-out */}
        <section className="mx-auto max-w-page px-4 pb-24 md:px-8">
          <div className="relative isolate overflow-hidden rounded-[var(--dz-r-lg,18px)] border border-[rgba(176,108,255,0.3)] bg-[radial-gradient(ellipse_80%_120%_at_100%_0%,rgba(176,108,255,0.28),transparent_60%),var(--dz-surface-1)] p-8 sm:p-12">
            <p className="lp-mono text-xs uppercase tracking-[0.2em] text-[var(--dz-accent)]">
              For organizers
            </p>
            <h2 className="lp-display mt-3 max-w-2xl text-3xl font-extrabold leading-[1.02] tracking-[-0.03em] sm:text-5xl">
              Run a club? Put your next event on the board.
            </h2>
            <p className="mt-4 max-w-lg text-zinc-300">
              Submit events for approval, manage registrations and share reports
              — all from your club workspace. Club accounts are set up by the
              EMS admin.
            </p>
            <Link
              href="/login/club"
              className="dz-btn dz-btn--accent mt-8 h-12 px-6 text-[15px]"
            >
              Club sign in
              <ArrowRight className="size-4" aria-hidden />
            </Link>
            <span
              aria-hidden
              className="lp-display pointer-events-none absolute -bottom-10 -right-4 -z-10 select-none text-[10rem] font-extrabold leading-none text-white/[0.03] sm:text-[14rem]"
            >
              EMS
            </span>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--dz-border)]">
        <div className="mx-auto flex max-w-page flex-wrap items-center justify-between gap-3 px-4 py-6 text-xs text-faint md:px-8">
          <p>EMS.MLRIT · Event management for MLR Institute of Technology</p>
          <nav aria-label="Footer" className="flex gap-4">
            <Link href="/discover" className="hover:text-white">
              Discover
            </Link>
            <Link href="/calendar" className="hover:text-white">
              Calendar
            </Link>
            <Link href="/clubs" className="hover:text-white">
              Clubs
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
