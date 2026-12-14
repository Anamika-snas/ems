"use client";

import type React from "react";
import { usePathname } from "next/navigation";
import {
  CalendarPlus,
  LayoutGrid,
  LayoutTemplate,
  UserRound,
} from "lucide-react";
import { Rail, type RailItem } from "./Rail";

const CLUB_RAIL: RailItem[] = [
  { id: "events", label: "Your events", icon: LayoutGrid, href: "/club" },
  {
    id: "create",
    label: "Create event",
    icon: CalendarPlus,
    href: "/club/event/create",
  },
  {
    id: "club-page",
    label: "Club page",
    icon: LayoutTemplate,
    href: "/club/club-page",
  },
  {
    id: "profile",
    label: "Club profile",
    icon: UserRound,
    href: "/club/profile",
  },
];

// An event's own workspace draws its own rail (its sections).
const EVENT_WORKSPACE = /^\/club\/event\/(?!create$)[^/]+$/;

/** Club rail + content column; event workspaces bring their own rail. */
export function ClubShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "/club";
  if (EVENT_WORKSPACE.test(pathname)) return <>{children}</>;

  const active = pathname.startsWith("/club/club-page")
    ? "club-page"
    : pathname.startsWith("/club/profile")
      ? "profile"
      : pathname === "/club/event/create"
        ? "create"
        : "events";

  return (
    <>
      <Rail items={CLUB_RAIL} activeId={active} />
      <main className="og-main">{children}</main>
    </>
  );
}
