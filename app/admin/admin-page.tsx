"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AdminHome } from "@/components/admin/AdminHome";
import { ADMIN_GROUPS, findTab } from "@/lib/admin/nav";

// One section shows at a time, so each loads on demand; AdminHome is the
// default landing section and stays in the first load.
function SectionFallback() {
  return <div className="min-h-64" aria-busy="true" />;
}
const lazyScreen = (load: () => Promise<React.ComponentType>) =>
  dynamic(load, { loading: SectionFallback });
const IICEventCalendar = lazyScreen(() =>
  import("@/components/iic-event-calendar").then((m) => m.IICEventCalendar)
);
const ManageSelfHostedEvents = lazyScreen(() =>
  import("@/components/manage-self-hosted-events").then(
    (m) => m.ManageSelfHostedEvents
  )
);
const ManageEvents = lazyScreen(() =>
  import("@/components/admin/ManageEvents").then((m) => m.ManageEvents)
);
const ManageUsers = lazyScreen(() =>
  import("@/components/admin/ManageUsers").then((m) => m.ManageUsers)
);
const CollegeReports = lazyScreen(() =>
  import("@/components/admin/CollegeReports").then((m) => m.CollegeReports)
);
const ManageDepartments = lazyScreen(() =>
  import("@/components/admin/ManageDepartments").then(
    (m) => m.ManageDepartments
  )
);
const AdminDashboard = lazyScreen(() =>
  import("@/components/admin/AdminDashboard").then((m) => m.AdminDashboard)
);
const AdminStudents = lazyScreen(() =>
  import("@/components/admin/AdminStudents").then((m) => m.AdminStudents)
);
const AdminRegistrations = lazyScreen(() =>
  import("@/components/admin/AdminRegistrations").then(
    (m) => m.AdminRegistrations
  )
);
const ManageCategories = lazyScreen(() =>
  import("@/components/admin/ManageCategories").then((m) => m.ManageCategories)
);
const AdminAnnouncements = lazyScreen(() =>
  import("@/components/admin/AdminAnnouncements").then(
    (m) => m.AdminAnnouncements
  )
);
const AuditLog = lazyScreen(() =>
  import("@/components/admin/AuditLog").then((m) => m.AuditLog)
);
const ClubsManager = lazyScreen(() =>
  import("@/components/admin/ClubsManager").then((m) => m.ClubsManager)
);
const ClubRequests = lazyScreen(() =>
  import("@/components/admin/ClubRequests").then((m) => m.ClubRequests)
);
const FacultyCoordinators = lazyScreen(() =>
  import("@/components/admin/FacultyCoordinators").then(
    (m) => m.FacultyCoordinators
  )
);
const Membership = lazyScreen(() =>
  import("@/components/admin/Membership").then((m) => m.Membership)
);
const ClubPerformance = lazyScreen(() =>
  import("@/components/admin/ClubPerformance").then((m) => m.ClubPerformance)
);
const EventCalendarAdmin = lazyScreen(() =>
  import("@/components/admin/EventCalendarAdmin").then(
    (m) => m.EventCalendarAdmin
  )
);
const LiveMonitoring = lazyScreen(() =>
  import("@/components/admin/LiveMonitoring").then((m) => m.LiveMonitoring)
);
const BudgetAdmin = lazyScreen(() =>
  import("@/components/admin/BudgetAdmin").then((m) => m.BudgetAdmin)
);
const ResourcesAdmin = lazyScreen(() =>
  import("@/components/admin/ResourcesAdmin").then((m) => m.ResourcesAdmin)
);
const CertificatesAdmin = lazyScreen(() =>
  import("@/components/admin/CertificatesAdmin").then(
    (m) => m.CertificatesAdmin
  )
);
const SemesterReviews = lazyScreen(() =>
  import("@/components/admin/SemesterReviews").then((m) => m.SemesterReviews)
);
const SuggestionsAdmin = lazyScreen(() =>
  import("@/components/admin/SuggestionsAdmin").then((m) => m.SuggestionsAdmin)
);
const ChangePassword = lazyScreen(() =>
  import("@/components/change-password").then((m) => m.ChangePassword)
);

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
        <section className="dz-panel dz-calendar min-w-0 rounded-2xl p-5 text-ui [overflow-wrap:anywhere] max-md:p-3.5 [&_table]:[overflow-wrap:break-word]">
          {SCREENS[current.tab]?.()}
        </section>
      </div>
    </div>
  );
}
