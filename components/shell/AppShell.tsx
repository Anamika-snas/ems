"use client";

import type React from "react";
import { Suspense } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import {
  LayoutTemplate,
  Award,
  Bell,
  Handshake,
  Lightbulb,
  Star,
  Gauge,
  Megaphone,
  FileBarChart,
  Building2,
  CalendarCheck,
  CalendarDays,
  CalendarPlus,
  Home,
  LayoutGrid,
  Ticket,
  Trophy,
  UserRound,
  UsersRound,
  Settings,
  Wallet,
  Briefcase,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { ADMIN_GROUPS, groupOf } from "@/lib/admin/nav";
import { Rail } from "@/components/organizer/Rail";
import { TopBar } from "@/components/student/TopBar";
import { EventAmbience } from "@/components/student/EventAmbience";
import type { UserRole } from "@/components/discover/useUserRole";
import { HOME_OF, PROFILE_OF, useShellRole } from "./useShellRole";

type Item = {
  id: string;
  label: string;
  icon: LucideIcon;
  href: string;
  isActive: (path: string, q: URLSearchParams) => boolean;
};

const starts = (prefix: string) => (p: string) => p.startsWith(prefix);

/** A rail entry for one admin console group (opens its first section). */
function adminGroup(id: string, label: string, icon: LucideIcon): Item {
  const g = ADMIN_GROUPS.find((x) => x.id === id)!;
  return {
    id: `admin-${id}`,
    label,
    icon,
    href: `/admin?tab=${g.tabs[0].tab}`,
    isActive: (p, q) => p === "/admin" && groupOf(q.get("tab")).id === id,
  };
}

const EVENTS: Item = {
  id: "events",
  label: "Events",
  icon: Ticket,
  href: "/events",
  isActive: (p) => p.startsWith("/events"),
};
const CLUBS: Item = {
  id: "clubs",
  label: "Clubs",
  icon: UsersRound,
  href: "/clubs",
  isActive: starts("/clubs"),
};
const CALENDAR: Item = {
  id: "calendar",
  label: "Calendar",
  icon: CalendarDays,
  href: "/calendar",
  isActive: starts("/calendar"),
};
const HOME: Item = {
  id: "home",
  label: "Home",
  icon: Home,
  href: "/discover",
  isActive: starts("/discover"),
};

/** One menu per role; every role sees the same rail, top bar and frame. */
const MENUS: Record<UserRole | "guest", Item[]> = {
  guest: [HOME, EVENTS, CLUBS, CALENDAR],
  student: [
    HOME,
    {
      id: "overview",
      label: "Overview",
      icon: Gauge,
      href: "/student",
      isActive: starts("/student"),
    },
    EVENTS,
    {
      id: "bookings",
      label: "My events",
      icon: CalendarCheck,
      href: "/bookings",
      isActive: starts("/bookings"),
    },
    {
      id: "teams",
      label: "Teams",
      icon: Handshake,
      href: "/teams",
      isActive: starts("/teams"),
    },
    {
      id: "certificates",
      label: "Certificates",
      icon: Award,
      href: "/certificates",
      isActive: starts("/certificates"),
    },
    CLUBS,
    CALENDAR,
    {
      id: "notifications",
      label: "Alerts",
      icon: Bell,
      href: "/notifications",
      isActive: starts("/notifications"),
    },
    {
      id: "feedback",
      label: "Feedback",
      icon: Star,
      href: "/feedback",
      isActive: starts("/feedback"),
    },
    {
      id: "suggest",
      label: "Suggest",
      icon: Lightbulb,
      href: "/suggest",
      isActive: starts("/suggest"),
    },
    {
      id: "activity",
      label: "Activity",
      icon: Trophy,
      href: "/activity",
      isActive: starts("/activity"),
    },
    {
      id: "profile",
      label: "Profile",
      icon: UserRound,
      href: "/user/profile",
      isActive: starts("/user/profile"),
    },
  ],
  club: [
    {
      id: "club-overview",
      label: "Overview",
      icon: Gauge,
      href: "/club/overview",
      isActive: starts("/club/overview"),
    },
    {
      id: "my-events",
      label: "My events",
      icon: LayoutGrid,
      href: "/club",
      isActive: (p) =>
        p === "/club" ||
        (p.startsWith("/club/event/") && p !== "/club/event/create"),
    },
    {
      id: "create",
      label: "Create",
      icon: CalendarPlus,
      href: "/club/event/create",
      isActive: (p) => p === "/club/event/create",
    },
    CALENDAR,
    EVENTS,
    {
      id: "club-activity",
      label: "Activity",
      icon: Megaphone,
      href: "/club/activity",
      isActive: starts("/club/activity"),
    },
    {
      id: "club-members",
      label: "Members",
      icon: UsersRound,
      href: "/club/members",
      isActive: starts("/club/members"),
    },
    {
      id: "club-certificates",
      label: "Certificates",
      icon: Award,
      href: "/club/certificates",
      isActive: starts("/club/certificates"),
    },
    {
      id: "club-budget",
      label: "Budget",
      icon: Wallet,
      href: "/club/budget",
      isActive: starts("/club/budget"),
    },
    {
      id: "club-bookings",
      label: "Venues",
      icon: Building2,
      href: "/club/bookings",
      isActive: starts("/club/bookings"),
    },
    {
      id: "club-report",
      label: "Report",
      icon: FileBarChart,
      href: "/club/semester-report",
      isActive: starts("/club/semester-report"),
    },
    {
      id: "club-page",
      label: "Club page",
      icon: LayoutTemplate,
      href: "/club/club-page",
      isActive: starts("/club/club-page"),
    },
    {
      id: "club-profile",
      label: "Profile",
      icon: Building2,
      href: "/club/profile",
      isActive: starts("/club/profile"),
    },
  ],
  // One entry per section group; the console lists every section.
  admin: [
    adminGroup("overview", "Dashboard", Gauge),
    adminGroup("clubs", "Clubs", Building2),
    adminGroup("events", "Events", LayoutGrid),
    adminGroup("operations", "Operations", Wallet),
    adminGroup("reporting", "Reports", FileBarChart),
    adminGroup("system", "System", Settings),
    CALENDAR,
  ],
  faculty: [
    {
      id: "my-clubs",
      label: "My clubs",
      icon: Briefcase,
      href: "/faculty",
      isActive: (p) => p === "/faculty",
    },
    {
      id: "iic",
      label: "IIC",
      icon: CalendarCheck,
      href: "/faculty/iic",
      isActive: starts("/faculty/iic"),
    },
    CALENDAR,
    EVENTS,
    CLUBS,
  ],
};

// An event's workspace draws the same rail with its own sections.
const OWN_RAIL = /^\/club\/event\/(?!create$)[^/]+$/;

function ShellRail() {
  const role = useShellRole();
  const path = usePathname() ?? "";
  const q = useSearchParams();
  const items = MENUS[role];
  const active = items.find((i) => i.isActive(path, q))?.id ?? "";
  return (
    <Rail
      items={items}
      activeId={active}
      labels
      homeHref={HOME_OF[role]}
      homeLabel="Home"
      profileHref={PROFILE_OF[role]}
    />
  );
}

/**
 * The one app frame: labelled rail on the left (bottom bar on phones),
 * slim top bar (search, notifications, account), content column.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname() ?? "";
  if (OWN_RAIL.test(path)) return <>{children}</>;
  return (
    <>
      {/* The sky behind an open event page; nothing on other pages. */}
      <EventAmbience />
      {/* useSearchParams needs a Suspense boundary. */}
      <Suspense>
        <ShellRail />
      </Suspense>
      <div className="og-app">
        <TopBar />
        <main className="og-app-main">{children}</main>
      </div>
    </>
  );
}

/** Same frame for a page that brings its own rail (event workspace). */
export function AppColumn({ children }: { children: React.ReactNode }) {
  return (
    <div className="og-app">
      <TopBar />
      <main className="og-app-main">{children}</main>
    </div>
  );
}
