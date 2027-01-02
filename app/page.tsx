import Link from "next/link";
import { Inter } from "next/font/google";
import { ArrowRight, ChevronRight, Menu } from "lucide-react";
import "@/components/discover/discover.css";
import "./landing.css";
import { getMyRole, getSessionUser } from "@/lib/backend";
import { SHARE_IMAGE } from "@/lib/site";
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

const campusLinks = (
  <>
    <Link href="/events">Events</Link>
    <Link href="/clubs">Clubs</Link>
    <Link href="/calendar">Calendar</Link>
  </>
);

export const metadata = {
  title: "EMS.MLRIT: campus events at MLR Institute of Technology",
  description:
    "Workshops, hackathons, fests and club events at MLRIT. Register, get your entry pass and keep your certificates in one place.",
  openGraph: {
    title: "EMS.MLRIT: campus events at MLR Institute of Technology",
    description:
      "Workshops, hackathons, fests and club events at MLRIT, in one place.",
    siteName: "EMS.MLRIT",
    type: "website",
    images: SHARE_IMAGE,
  },
};

export default async function LandingPage() {
  const signedIn = !!(await getSessionUser());
  // Each role opens its own portal.
  const role = signedIn ? await getMyRole() : null;
  const appHome =
    role === "club"
      ? "/club"
      : role === "admin"
        ? "/admin"
        : role === "faculty"
          ? "/faculty"
          : "/discover";
  // Signed out, the button does what it says: the public events feed.
  const go = signedIn ? appHome : "/discover";

  // Start with the public feed, then show how a registration works.
  const screens: StageScreen[] = [
    {
      key: "home",
      node: <HomeScreen />,
    },
    {
      key: "events",
      node: <EventsScreen />,
    },
    {
      key: "login",
      node: <LoginScreen />,
    },
    {
      key: "register",
      node: <EventDetailScreen />,
    },
    {
      key: "pass",
      node: <TicketsScreen />,
    },
    {
      key: "clubs",
      node: <ClubsScreen />,
    },
    {
      key: "calendar",
      node: <CalendarScreen />,
    },
    {
      key: "home-dash",
      node: <DashboardScreen />,
    },
    {
      key: "news",
      node: <AnnouncementsScreen />,
    },
    {
      key: "certs",
      node: <CertificatesScreen />,
    },
  ];

  return (
    <div className={`${inter.variable} dz dark lp`}>
      <header className="lp-header">
        <div className="lp-bar">
          <Link
            href="/"
            className="lp-brand"
            aria-label="EMS.MLRIT – Event Management System"
          >
            EMS<span>.MLRIT</span>
          </Link>
          <nav aria-label="Campus" className="lp-nav">
            {campusLinks}
          </nav>
          <div className="lp-account">
            <Link href={signedIn ? appHome : "/login"} className="lp-sign-in">
              {signedIn ? "Open app" : "Sign in"}
            </Link>
            <button
              type="button"
              className="lp-menu-button"
              popoverTarget="lp-menu"
              aria-label="Campus menu"
            >
              <Menu size={21} aria-hidden />
            </button>
            <nav id="lp-menu" popover="auto" aria-label="Campus">
              {campusLinks}
            </nav>
          </div>
        </div>
      </header>

      <main id="main" tabIndex={-1} className="grid outline-none">
        <PhoneStage screens={screens}>
          <h1 className="lp-title">
            <span className="lp-ems">EMS</span>{" "}
            <span className="lp-name">Event Management System for MLRIT</span>
          </h1>
          <p className="lp-description">
            Hackathons, fests, workshops, club events. Pick one, register, and
            walk in with the QR pass on your phone.
          </p>
          <div className="lp-actions">
            <Link href={go} className="lp-cta">
              {signedIn ? "Open app" : "See what’s on"}
              <ArrowRight size={18} aria-hidden />
            </Link>
            {!signedIn && (
              <Link href="/signup/student" className="lp-sign-up">
                Create an account <ChevronRight size={17} aria-hidden />
              </Link>
            )}
          </div>
        </PhoneStage>
      </main>
    </div>
  );
}
