/**
 * lib/admin/nav.ts
 *
 * The admin console's sections, grouped as the console's side menu shows
 * them. Tab keys stay stable (old links like ?tab=clubs keep working).
 * The app rail shows one entry per group; the page shows every section.
 */

export type AdminTab = {
  tab: string;
  label: string;
  title: string;
  subtitle: string;
};

export type AdminGroup = { id: string; label: string; tabs: AdminTab[] };

export const ADMIN_GROUPS: AdminGroup[] = [
  {
    id: "overview",
    label: "Overview",
    tabs: [
      {
        tab: "dashboard",
        label: "Dashboard",
        title: "Dashboard",
        subtitle:
          "What needs you today, what is running, and how the college is doing.",
      },
      {
        tab: "analytics",
        label: "Analytics",
        title: "Analytics",
        subtitle:
          "Events by stage and category, registrations and fees, college-wide.",
      },
    ],
  },
  {
    id: "clubs",
    label: "Club management",
    tabs: [
      {
        tab: "clubs",
        label: "All clubs",
        title: "All clubs",
        subtitle:
          "Every club with its status, coordinator, leads and numbers. Add, edit, suspend or archive a club.",
      },
      {
        tab: "club-requests",
        label: "Club requests",
        title: "Club requests",
        subtitle:
          "Students and faculty asking to start a club. Approving creates the club and its login.",
      },
      {
        tab: "faculty",
        label: "Faculty coordinators",
        title: "Faculty coordinators",
        subtitle:
          "Who supervises which club, and how involved each coordinator is.",
      },
      {
        tab: "membership",
        label: "Membership",
        title: "Membership",
        subtitle: "Members of any club. Name the president and club leads.",
      },
      {
        tab: "performance",
        label: "Club performance",
        title: "Club performance",
        subtitle:
          "Clubs measured on recorded activity. The scoring is shown in full and the weights are yours to set.",
      },
    ],
  },
  {
    id: "events",
    label: "Event management",
    tabs: [
      {
        tab: "events",
        label: "All events",
        title: "All events",
        subtitle:
          "Every event on the site. Add events that go live at once, edit or hide any event, and delete ones nobody registered for.",
      },
      {
        tab: "approvals",
        label: "Event approvals",
        title: "Event approvals",
        subtitle:
          "Approve, reject, ask for changes or comment. Approved events can be cancelled. Every step is kept in the history.",
      },
      {
        tab: "calendar",
        label: "Event calendar",
        title: "Event calendar",
        subtitle:
          "Every club's events by month, week or day, with venue and booking clashes flagged.",
      },
      {
        tab: "monitoring",
        label: "Live monitoring",
        title: "Live monitoring",
        subtitle:
          "Today's and running events with registrations, seats and check-ins. Updates every 15 seconds.",
      },
      {
        tab: "suggestions",
        label: "Student suggestions",
        title: "Student suggestions",
        subtitle:
          "Events students would like on campus. Accept, reject or take one up for review; the student sees your answer.",
      },
    ],
  },
  {
    id: "operations",
    label: "Operations",
    tabs: [
      {
        tab: "budget",
        label: "Budget & finance",
        title: "Budget & finance",
        subtitle:
          "Allocate money to clubs, decide requests, and check bills. Amounts in INR.",
      },
      {
        tab: "resources",
        label: "Venues & resources",
        title: "Venues & resources",
        subtitle:
          "Halls, labs and equipment, booking requests and who has what when. Double booking is blocked.",
      },
      {
        tab: "certificates",
        label: "Certificates",
        title: "Certificates",
        subtitle:
          "Every certificate issued, results waiting for verification, and revocation.",
      },
      {
        tab: "announcements",
        label: "Announcements",
        title: "Announcements",
        subtitle:
          "Notices to everyone or chosen groups, with scheduling, expiry and read counts.",
      },
    ],
  },
  {
    id: "reporting",
    label: "Reporting",
    tabs: [
      {
        tab: "semester-reviews",
        label: "Semester reviews",
        title: "Semester reviews",
        subtitle:
          "Each club's end-of-semester report. Approve, ask for corrections, and chase missing ones.",
      },
      {
        tab: "reports",
        label: "Activity reports",
        title: "Activity reports",
        subtitle:
          "Events held, attendance by branch and year, and winners for a semester or academic year. Download one Excel file for NAAC / IIC.",
      },
      {
        tab: "audit",
        label: "Audit logs",
        title: "Audit logs",
        subtitle:
          "Who did what and when, with old and new values. Entries can't be edited or deleted.",
      },
    ],
  },
  {
    id: "system",
    label: "System",
    tabs: [
      {
        tab: "departments",
        label: "Departments",
        title: "Departments",
        subtitle:
          "Departments clubs pick as an event's organiser, and the roll number codes that map students to them.",
      },
      {
        tab: "categories",
        label: "Event categories",
        title: "Event categories",
        subtitle:
          "Categories clubs pick for an event. Add, rename, reorder or hide them.",
      },
      {
        tab: "users",
        label: "Accounts",
        title: "Accounts",
        subtitle:
          "Block or unblock any account, and change roles (make faculty accounts here).",
      },
      {
        tab: "students",
        label: "Students",
        title: "Students",
        subtitle:
          "Every student with roll number, branch, year and section. Block or unblock an account.",
      },
      {
        tab: "registrations",
        label: "Registrations",
        title: "Registrations",
        subtitle:
          "Every registration across all clubs. Filter and download as CSV (opens in Excel).",
      },
      {
        tab: "iic",
        label: "IIC calendar",
        title: "IIC calendar",
        subtitle: "Plan and track IIC activities by semester and quarter.",
      },
      {
        tab: "account",
        label: "Your account",
        title: "Your account",
        subtitle: "Change the password you sign in with.",
      },
    ],
  },
];

/** Work that waits for the admin, and the section that handles it. */
export const QUEUES = [
  { key: "events", label: "Events to review", tab: "approvals" },
  { key: "clubRequests", label: "Club requests", tab: "club-requests" },
  { key: "budgets", label: "Budget requests", tab: "budget" },
  { key: "bookings", label: "Booking requests", tab: "resources" },
  { key: "reviews", label: "Semester reports", tab: "semester-reviews" },
  { key: "results", label: "Results to verify", tab: "certificates" },
] as const;
export type QueueKey = (typeof QUEUES)[number]["key"];

export const ADMIN_TABS = ADMIN_GROUPS.flatMap((g) => g.tabs);
export const DEFAULT_TAB = "dashboard";

export function findTab(tab: string | null): AdminTab {
  return (
    ADMIN_TABS.find((t) => t.tab === tab) ??
    ADMIN_TABS.find((t) => t.tab === DEFAULT_TAB)!
  );
}

export function groupOf(tab: string | null): AdminGroup {
  const t = findTab(tab).tab;
  return ADMIN_GROUPS.find((g) => g.tabs.some((x) => x.tab === t))!;
}
