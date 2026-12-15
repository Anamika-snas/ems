"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { IICEventCalendar } from "@/components/iic-event-calendar";
import { ManageSelfHostedEvents } from "@/components/manage-self-hosted-events";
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
import { AdminHome } from "@/components/admin/AdminHome";
import { ClubsManager } from "@/components/admin/ClubsManager";
import { ClubRequests } from "@/components/admin/ClubRequests";
import { FacultyCoordinators } from "@/components/admin/FacultyCoordinators";
import { Membership } from "@/components/admin/Membership";
import { ClubPerformance } from "@/components/admin/ClubPerformance";
import { EventCalendarAdmin } from "@/components/admin/EventCalendarAdmin";
import { LiveMonitoring } from "@/components/admin/LiveMonitoring";
import { BudgetAdmin } from "@/components/admin/BudgetAdmin";
import { ResourcesAdmin } from "@/components/admin/ResourcesAdmin";
import { CertificatesAdmin } from "@/components/admin/CertificatesAdmin";
import { SemesterReviews } from "@/components/admin/SemesterReviews";
import { SuggestionsAdmin } from "@/components/admin/SuggestionsAdmin";
import { ChangePassword } from "@/components/change-password";
import { ADMIN_GROUPS, findTab } from "@/lib/admin/nav";

const SCREENS: Record<string, () => React.ReactNode> = {
  dashboard: () => <AdminHome />,
  analytics: () => <AdminDashboard />,
  clubs: () => <ClubsManager />,
  "club-requests": () => <ClubRequests />,
  faculty: () => <FacultyCoordinators />,
  membership: () => <Membership />,
  performance: () => <ClubPerformance />,
  events: () => <ManageEvents />,
  approvals: () => <ManageSelfHostedEvents />,
  calendar: () => <EventCalendarAdmin />,
  monitoring: () => <LiveMonitoring />,
  suggestions: () => <SuggestionsAdmin />,
  budget: () => <BudgetAdmin />,
  resources: () => <ResourcesAdmin />,
  certificates: () => <CertificatesAdmin />,
  announcements: () => <AdminAnnouncements />,
  "semester-reviews": () => <SemesterReviews />,
  reports: () => <CollegeReports />,
  audit: () => <AuditLog />,
  departments: () => <ManageDepartments />,
  categories: () => <ManageCategories />,
  users: () => <ManageUsers />,
  students: () => <AdminStudents />,
  registrations: () => <AdminRegistrations />,
  iic: () => <IICEventCalendar />,
  account: () => <ChangePassword />,
};

/**
 * The college admin console: a grouped section menu on the left (a picker
 * on phones) and the chosen section, picked by ?tab=. Every section's API
 * checks the admin role on the server; this page only arranges them.
 */
export default function AdminPage() {
  const router = useRouter();
  const current = findTab(useSearchParams().get("tab"));

  return (
    <div className="grid gap-6 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-8">
      <nav aria-label="Admin sections" className="max-lg:hidden">
        <div className="sticky top-20 space-y-5">
          {ADMIN_GROUPS.map((g) => (
            <div key={g.id}>
              <p className="px-2 text-[11px] font-medium uppercase tracking-wider text-[var(--dz-faint)]">
                {g.label}
              </p>
              <ul className="mt-1.5 space-y-0.5">
                {g.tabs.map((t) => {
                  const on = t.tab === current.tab;
                  return (
                    <li key={t.tab}>
                      <Link
                        href={`/admin?tab=${t.tab}`}
                        aria-current={on ? "page" : undefined}
                        className={`block rounded-md px-2 py-1.5 text-[13px] transition-colors ${
                          on
                            ? "bg-[var(--dz-surface-2)] font-medium text-[var(--dz-text)]"
                            : "text-[var(--dz-muted)] hover:bg-[var(--dz-surface-1)] hover:text-[var(--dz-text)]"
                        }`}
                      >
                        {t.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </nav>

      <div className="flex min-w-0 flex-col gap-6">
        <div>
          <label className="mb-4 block lg:hidden">
            <span className="sr-only">Section</span>
            <select
              value={current.tab}
              onChange={(e) => router.push(`/admin?tab=${e.target.value}`)}
              className="h-10 w-full rounded-lg border border-[var(--dz-border)] bg-[var(--dz-surface-1)] px-3 text-sm text-[var(--dz-text)] [&>optgroup]:bg-[var(--dz-surface-2)]"
            >
              {ADMIN_GROUPS.map((g) => (
                <optgroup key={g.id} label={g.label}>
                  {g.tabs.map((t) => (
                    <option key={t.tab} value={t.tab}>
                      {t.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <p className="text-ui font-medium text-[var(--dz-accent)]">
            Admin console
          </p>
          <h1 className="mt-1 text-2xl font-semibold leading-tight tracking-[-0.02em] sm:text-[28px]">
            {current.title}
          </h1>
          <p className="mt-1.5 max-w-3xl text-sm text-[var(--dz-muted)]">
            {current.subtitle}
          </p>
        </div>

        {/* The shell's `dark` class switches the shadcn pieces to dark tokens;
            dz-calendar trims the older components' own page wrappers. */}
        <section className="dz-panel dz-calendar rounded-2xl p-5 text-ui max-md:p-3.5">
          {SCREENS[current.tab]?.()}
        </section>
      </div>
    </div>
  );
}
