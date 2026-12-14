import { getActor } from "@/lib/auth/actor";
import Link from "next/link";
import {
  Bricolage_Grotesque,
  Inter,
  JetBrains_Mono,
  Outfit,
} from "next/font/google";
import { getServerSession } from "next-auth";
import { ArrowRight } from "lucide-react";
import "@/components/discover/discover.css";
import "./landing.css";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { StarMark } from "@/components/landing/HeroStar";
import { HeroRocket } from "@/components/landing/HeroRocket";
import { LaunchExplore } from "@/components/landing/LaunchExplore";
import { HeroBackdrop } from "@/components/landing/HeroBackdrop";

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

  return (
    // One screen only: the page never scrolls.
    <div
      className={`${inter.variable} ${display.variable} ${hero.variable} ${mono.variable} dz dark lp h-[100svh] overflow-hidden`}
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
                <Link href="/login" className="dz-btn dz-btn--ghost h-9">
                  Sign in
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="h-full">
        {/* Hero: purple sky, dark arc, chrome rocket, wireframe range. */}
        <section className="lp-hero relative isolate flex h-full items-center justify-center overflow-hidden">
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
              href={signedIn ? appHome : "/login"}
              className="lp-explore"
            >
              <span>Explore</span>
              <ArrowRight className="lp-explore-arrow" aria-hidden />
            </LaunchExplore>
            {!signedIn && (
              <Link href="/signup/student" className="lp-hero-alt">
                New here? Create an account
              </Link>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
