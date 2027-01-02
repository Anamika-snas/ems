"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { useUserRole } from "@/components/discover/useUserRole";

/** Quiet footer: wordmark, short line, links, legal. */
export function Footer() {
  const { data: session } = useSession();
  const role = useUserRole(session?.user?.email);
  // Bookings and certificates are student pages.
  const student = !session?.user || role === "student";
  return (
    <footer className="st-footer">
      <div className="mx-auto flex max-w-5xl flex-wrap items-start justify-between gap-10">
        <div>
          <p className="st-footer-word">EMS · MLRIT</p>
          <p className="st-footer-note mt-2 max-w-xs text-sm leading-relaxed">
            Every club event at MLRIT, in one place. Find it, grab a pass, show
            up.
          </p>
        </div>
        <nav
          aria-label="Footer"
          className="grid grid-cols-2 gap-x-12 gap-y-2.5"
        >
          <Link href="/events">All events</Link>
          {student && <Link href="/bookings">My bookings</Link>}
          <Link href="/clubs">Clubs</Link>
          {student && <Link href="/certificates">Certificates</Link>}
          <Link href="/calendar">Calendar</Link>
          {!session?.user && <Link href="/login">Login</Link>}
        </nav>
      </div>
      <p className="st-footer-legal mx-auto mt-10 max-w-5xl pt-5 text-xs">
        © {new Date().getFullYear()} MLRIT · Event Management System
      </p>
    </footer>
  );
}
