"use client";

import type React from "react";
import { Suspense } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import {
  Award,
  BadgeCheck,
  ClipboardList,
  Gauge,
  GraduationCap,
  History,
  Megaphone,
  Tags,
  FileBarChart,
  Landmark,
  Building2,
  CalendarCheck,
  CalendarDays,
  CalendarPlus,
  Home,
  LayoutGrid,
  Ticket,
  UserCog,
  UserRound,
  UsersRound,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Rail } from "@/components/organizer/Rail";
import { TopBar } from "@/components/student/TopBar";
import { EventAmbience } from "@/components/student/EventAmbience";
import type { UserRole } from "@/components/discover/useUserRole";
import { HOME_OF, PROFILE_OF, useShellRole } from "./useShellRole";

// Admin tabs other than approvals (the default one).
const ADMIN_TABS = [
  "dashboard",
  "events",
  "clubs",
  "departments",
  "categories",
  "students",
  "registrations",
  "announcements",
  "audit",
  "users",
  "reports",
  "iic",
  "account",
];

type Item = {
  id: string;
  label: string;
  icon: LucideIcon;
  href: string;
  isActive: (path: string, q: URLSearchParams) => boolean;
};

const starts = (prefix: string) => (p: string) => p.startsWith(prefix);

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
    EVENTS,
    {
      id: "bookings",
      label: "Bookings",
      icon: CalendarCheck,
      href: "/bookings",
      isActive: starts("/bookings"),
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
      id: "profile",
      label: "Profile",
      icon: UserRound,
      href: "/user/profile",
      isActive: starts("/user/profile"),
    },
  ],
  club: [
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
      id: "club-profile",
      label: "Profile",
      icon: Building2,
      href: "/club/profile",
      isActive: starts("/club/profile"),
    },
  ],
  admin: [
    {
      id: "dashboard",
      label: "Dashboard",
      icon: Gauge,
      href: "/admin?tab=dashboard",
      isActive: (p, q) => p === "/admin" && q.get("tab") === "dashboard",
    },
    {
      id: "approvals",
      label: "Approvals",
      icon: BadgeCheck,
      href: "/admin?tab=approvals",
      isActive: (p, q) =>
        p === "/admin" && !ADMIN_TABS.includes(q.get("tab") ?? ""),
    },
    {
      id: "events-admin",
      label: "Events",
      icon: LayoutGrid,
      href: "/admin?tab=events",
      isActive: (p, q) => p === "/admin" && q.get("tab") === "events",
    },
    {
      id: "clubs-admin",
      label: "Clubs",
      icon: Building2,
      href: "/admin?tab=clubs",
      isActive: (p, q) => p === "/admin" && q.get("tab") === "clubs",
    },
    {
      id: "departments",
      label: "Departments",
      icon: Landmark,
      href: "/admin?tab=departments",
      isActive: (p, q) => p === "/admin" && q.get("tab") === "departments",
    },
    {
      id: "categories",
      label: "Categories",
      icon: Tags,
      href: "/admin?tab=categories",
      isActive: (p, q) => p === "/admin" && q.get("tab") === "categories",
    },
    {
      id: "students",
      label: "Students",
      icon: GraduationCap,
      href: "/admin?tab=students",
      isActive: (p, q) => p === "/admin" && q.get("tab") === "students",
    },
    {
      id: "registrations",
      label: "Registrations",
      icon: ClipboardList,
      href: "/admin?tab=registrations",
      isActive: (p, q) => p === "/admin" && q.get("tab") === "registrations",
    },
    {
      id: "announcements",
      label: "Announcements",
      icon: Megaphone,
      href: "/admin?tab=announcements",
      isActive: (p, q) => p === "/admin" && q.get("tab") === "announcements",
    },
    {
      id: "audit",
      label: "Audit log",
      icon: History,
      href: "/admin?tab=audit",
      isActive: (p, q) => p === "/admin" && q.get("tab") === "audit",
    },
    {
      id: "users",
      label: "Accounts",
      icon: UserCog,
      href: "/admin?tab=users",
      isActive: (p, q) => p === "/admin" && q.get("tab") === "users",
    },
    {
      id: "reports",
      label: "Reports",
      icon: FileBarChart,
      href: "/admin?tab=reports",
      isActive: (p, q) => p === "/admin" && q.get("tab") === "reports",
    },
    {
      id: "iic",
      label: "IIC",
      icon: CalendarCheck,
      href: "/admin?tab=iic",
      isActive: (p, q) => p === "/admin" && q.get("tab") === "iic",
    },
    // No public Events/Clubs links here: they read as duplicates of the
    // admin tabs above. Each admin row has an "Open" link to its page.
    CALENDAR,
  ],
  faculty: [
    {
      id: "iic",
      label: "IIC",
      icon: CalendarCheck,
      href: "/faculty",
      isActive: starts("/faculty"),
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
