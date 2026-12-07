"use client";

import { useSearchParams } from "next/navigation";
import { IICEventCalendar } from "@/components/iic-event-calendar";
import { ManageSelfHostedEvents } from "@/components/manage-self-hosted-events";
import { ManageClubs } from "@/components/admin/ManageClubs";
import { ManageEvents } from "@/components/admin/ManageEvents";
import { ManageUsers } from "@/components/admin/ManageUsers";
import { CollegeReports } from "@/components/admin/CollegeReports";
import { ManageDepartments } from "@/components/admin/ManageDepartments";
import { AdminDashboard } from "@/components/admin/AdminDashboard";
import { AdminStudents } from "@/components/admin/AdminStudents";
import { AdminRegistrations } from "@/components/admin/AdminRegistrations";
import { ManageCategories } from "@/components/admin/ManageCategories";
import { AdminAnnouncements } from "@/components/admin/AdminAnnouncements";
import { AuditLog } from "@/components/admin/AuditLog";
import { ChangePassword } from "@/components/change-password";

// Sections of the admin console, picked by ?tab= from the sidebar.
// The admin is the super admin: approves every club event, adds, edits and
// removes events, adds and removes clubs, and blocks or unblocks any account.
const SECTIONS = {
  dashboard: {
    title: "Dashboard",
    subtitle: "College-wide numbers and what needs your attention.",
  },
  approvals: {
    title: "Event approvals",
    subtitle:
      "Every club event needs your approval before it goes public. You can also take an approval back.",
  },
  events: {
    title: "All events",
    subtitle:
      "Every event on the site. Add events that go live at once, edit or hide any event, and delete ones nobody registered for.",
  },
  clubs: {
    title: "Clubs",
    subtitle:
      "Add a club with its login, or remove one. Removed clubs are hidden and can't sign in; you can restore them.",
  },
  departments: {
    title: "Departments",
    subtitle:
      "Departments clubs pick as an event's organiser, and the roll number codes that map students to them.",
  },
  categories: {
    title: "Event categories",
    subtitle:
      "Categories clubs pick for an event. Add, rename, reorder or hide them.",
  },
  students: {
    title: "Students",
    subtitle:
      "Every student with roll number, branch, year and section. Block or unblock an account.",
  },
  registrations: {
    title: "Registrations",
    subtitle:
      "Every registration across all clubs. Filter and download as CSV (opens in Excel).",
  },
  announcements: {
    title: "Announcements",
    subtitle:
      "Post notices to everyone, students or clubs. Hide any notice, clubs' too.",
  },
  audit: {
    title: "Audit log",
    subtitle: "Who did what and when: approvals, edits, blocks and more.",
  },
  users: {
    title: "Accounts",
    subtitle: "Block or unblock any account, and change roles.",
  },
  reports: {
    title: "College reports",
    subtitle:
      "Events held, attendance by branch and year, and winners for a semester or academic year. Download one Excel file for NAAC / IIC.",
  },
  account: {
    title: "Your account",
    subtitle: "Change the password you sign in with.",
  },
  iic: {
    title: "IIC calendar",
    subtitle: "Plan and track IIC activities by semester and quarter.",
  },
} as const;
type Section = keyof typeof SECTIONS;

export default function AdminPage() {
  const tab = useSearchParams().get("tab");
  const section: Section =
    tab && tab in SECTIONS ? (tab as Section) : "approvals";

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="text-ui font-medium text-[var(--dz-accent)]">
          Admin console
        </p>
        <h1 className="mt-1 text-2xl font-semibold leading-tight tracking-[-0.02em] sm:text-[28px]">
          {SECTIONS[section].title}
        </h1>
        <p className="mt-1.5 text-sm text-[var(--dz-muted)]">
          {SECTIONS[section].subtitle}
        </p>
      </div>

      {/* The shell's `dark` class switches the shadcn pieces to dark tokens;
          dz-calendar trims the older components' own page wrappers. */}
      <section className="dz-panel dz-calendar rounded-2xl p-5 text-ui max-md:p-3.5">
        {section === "account" ? (
          <ChangePassword />
        ) : section === "dashboard" ? (
          <AdminDashboard />
        ) : section === "students" ? (
          <AdminStudents />
        ) : section === "registrations" ? (
          <AdminRegistrations />
        ) : section === "categories" ? (
          <ManageCategories />
        ) : section === "announcements" ? (
          <AdminAnnouncements />
        ) : section === "audit" ? (
          <AuditLog />
        ) : section === "iic" ? (
          <IICEventCalendar />
        ) : section === "events" ? (
          <ManageEvents />
        ) : section === "clubs" ? (
          <ManageClubs />
        ) : section === "departments" ? (
          <ManageDepartments />
        ) : section === "reports" ? (
          <CollegeReports />
        ) : section === "users" ? (
          <ManageUsers />
        ) : (
          <ManageSelfHostedEvents />
        )}
      </section>
    </div>
  );
}
