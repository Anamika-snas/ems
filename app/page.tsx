import type { CSSProperties } from "react";
import { getActor } from "@/lib/auth/actor";
import Link from "next/link";
import { Inter } from "next/font/google";
import { getServerSession } from "next-auth";
import { ArrowRight } from "lucide-react";
import "@/components/discover/discover.css";
import "./landing.css";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { StarMark } from "@/components/landing/HeroStar";
import { PhoneStage, type StageScreen } from "@/components/landing/PhoneStage";
import { LoginScreen } from "@/components/landing/screens/Login";
import { HomeScreen } from "@/components/landing/screens/Home";
import { EventsScreen } from "@/components/landing/screens/Events";
import { EventDetailScreen } from "@/components/landing/screens/EventDetail";
import { AnnouncementsScreen } from "@/components/landing/screens/Announcements";
import { CertificatesScreen } from "@/components/landing/screens/Certificates";
import { TicketsScreen } from "@/components/landing/screens/Tickets";
import { ClubsScreen } from "@/components/landing/screens/Clubs";
import { CalendarScreen } from "@/components/landing/screens/Calendar";
import { DashboardScreen } from "@/components/landing/screens/Dashboard";

// The hero is set in Geist, the app's own face (root layout); Inter is only
// the fallback the .dz stack names for the phone screens.
const inter = Inter({ subsets: ["latin"], variable: "--font-dz" });

/** Entrance delay for an `.lp-in` element, in ms. */
const delay = (ms: number) => ({ ["--d" as string]: ms }) as CSSProperties;

export const metadata = {
  title: "EMS.MLRIT: campus events at MLR Institute of Technology",
  description:
    "Workshops, hackathons, fests and club events at MLRIT. Register, get your entry pass and keep your certificates in one place.",
  openGraph: {
    title: "EMS.MLRIT: campus events at MLR Institute of Technology",
    description:
      "Workshops, hackathons, fests and club events at MLRIT, in one place.",
    type: "website",
  },
};

export default async function LandingPage() {
  const session = await getServerSession(authOptions);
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
  // Signed out, the button does what it says: the public events feed.
  const go = signedIn ? appHome : "/discover";

  // What the phone shows, in order, with the line beside it.
  const screens: StageScreen[] = [
    {
      key: "login",
      label: "Sign in",
      line: "Your college email, then straight into your portal.",
      node: <LoginScreen />,
    },
    {
      key: "home",
      label: "Discover",
      line: "What is live now, what is next, and every club in one feed.",
      node: <HomeScreen />,
    },
    {
      key: "events",
      label: "Events",
      line: "Browse by type: hackathons, workshops, culturals. Upcoming or past.",
      node: <EventsScreen />,
    },
    {
      key: "register",
      label: "Register",
      line: "Date, venue and fee on one card, then a single button to book.",
      node: <EventDetailScreen />,
    },
    {
      key: "pass",
      label: "Entry pass",
      line: "Your QR pass for the door. One scan per person.",
      node: <TicketsScreen />,
    },
    {
      key: "clubs",
      label: "Clubs",
      line: "Follow a club, join it, and see what it has on.",
      node: <ClubsScreen />,
    },
    {
      key: "calendar",
      label: "Calendar",
      line: "Every event on a month view, with Add to Google Calendar.",
      node: <CalendarScreen />,
    },
    {
      key: "home-dash",
      label: "Your home",
      line: "Today, your registrations, notices and certificate counts.",
      node: <DashboardScreen />,
    },
    {
      key: "news",
      label: "Announcements",
      line: "Club notices and booking updates in one feed.",
      node: <AnnouncementsScreen />,
    },
    {
      key: "certs",
      label: "Certificates",
      line: "Participation and winner certificates, each with a serial anyone can verify.",
      node: <CertificatesScreen />,
    },
  ];

  return (
    // One screen only: the page never scrolls.
    <div className={`${inter.variable} dz dark lp h-[100svh] overflow-hidden`}>
      {/* Top bar: brand + two actions. Same side edges as the hero below. */}
      <header className="absolute inset-x-0 top-0 z-20">
        <div className="lp-bar flex h-16 items-center justify-between">
          <Link
            href="/"
            className="flex min-h-11 items-center gap-2.5 text-[15px] font-semibold tracking-tight"
          >
            <StarMark className="size-8" />
            <span>
              EMS<span className="text-faint">.MLRIT</span>
            </span>
          </Link>
          <nav aria-label="Get started" className="flex items-center gap-2">
            {signedIn ? (
              <Link href={appHome} className="dz-btn dz-btn--accent lp-bar-btn">
                Open app
              </Link>
            ) : (
              <Link href="/login" className="dz-btn dz-btn--ghost lp-bar-btn">
                Sign in
              </Link>
            )}
          </nav>
        </div>
      </header>

      {/* The root layout already renders <main>. */}
      <section aria-label="EMS at MLRIT" className="relative h-full">
        <PhoneStage screens={screens}>
          <h1 className="lp-hero-title">
            <span className="lp-hero-kicker lp-in" style={delay(120)}>
              Welcome to
            </span>{" "}
            <span className="lp-hero-ems lp-in" style={delay(220)}>
              EMS
            </span>{" "}
            <span className="lp-hero-sub lp-in" style={delay(360)}>
              Event Management System
            </span>
          </h1>
          <p className="lp-hero-pitch lp-in" style={delay(460)}>
            <span>Every workshop, hackathon and fest at MLRIT.</span>{" "}
            <span>Discover, register and walk in with your pass ready.</span>
          </p>
          <div className="lp-hero-actions lp-in" style={delay(580)}>
            <Link href={go} className="lp-cta">
              <span>{signedIn ? "Open app" : "Browse events"}</span>
              <ArrowRight className="lp-cta-arrow" aria-hidden />
            </Link>
            {!signedIn && (
              <Link href="/signup/student" className="lp-hero-alt">
                <span className="lp-hero-alt-lead">New here?&nbsp;</span>
                Create an account
              </Link>
            )}
          </div>
        </PhoneStage>
      </section>
    </div>
  );
}
