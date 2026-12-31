/**
 * types/api.ts
 *
 * Shapes of the data the backend sends to the frontend. Types only, no code.
 * The same file is in the frontend and in backend/; the test
 * tests/shared-files.test.ts fails if the two copies differ.
 */

import type { ClubStatus } from "@/lib/admin/governance";
import type { CancellationRule } from "@/lib/events/cancellation";
import type { Stage } from "@/lib/events/lifecycle";
import type { RegistrationCheck } from "@/lib/events/registration-rules";

// ── lib/college/student-profile.ts ──

export type StudentProfile = {
  email: string;
  name: string;
  roll_no: string | null;
  branch: string | null;
  year_of_study: number | null;
  department_id: string | null;
  department: string | null;
  section: string | null;
  phone: string | null;
};

// ── lib/student/explore.ts ──

export type ExploreEvent = {
  id: string;
  name: string;
  description: string | null;
  start_datetime: string | null;
  end_datetime: string | null;
  event_type: string | null;
  theme: string | null;
  venue: string | null;
  city: string | null;
  banners: Record<string, string> | null;
  status: string | null;
  category: string | null;
  theme_colors: Record<string, string> | null;
  club: { name: string } | null;
  club_id: string | null;
  department_id: string | null;
  department: string | null;
  mode: "in_person" | "online" | "hybrid";
  participation: string;
  closes_at: string | null;
  target_department_ids: string[];
  stage: Stage;
  registrations: number;
  seats_left: number | null;
  /** Registration is open (for this student, when signed in as one). */
  can_register: boolean;
  registered: boolean;
};

// ── lib/admin/oversight.ts ──

export type OversightEvent = {
  id: string;
  name: string;
  club_id: string | null;
  club_name: string | null;
  department: string | null;
  category: string | null;
  venue: string | null;
  start_datetime: string | null;
  end_datetime: string | null;
  status: string;
  stage: Stage;
  changes_requested: boolean;
  poster: string | null;
  estimated_participants: number | null;
  estimated_budget: number | null;
  registrations: number;
  confirmed: number;
  attended: number;
  capacity: number | null;
  seats_left: number | null;
  submitted_at: string | null;
  updated_at: string | null;
};

export type BookingClash = {
  resource: string;
  a: {
    id: string;
    purpose: string;
    club: string | null;
    status: string;
    starts_at: string;
    ends_at: string;
  };
  b: {
    id: string;
    purpose: string;
    club: string | null;
    status: string;
    starts_at: string;
    ends_at: string;
  };
};

// ── lib/notifications.ts ──

export type NotificationKind =
  | "registration"
  | "reminder"
  | "deadline"
  | "event_change"
  | "new_event"
  | "recruitment"
  | "certificate"
  | "team_invite"
  | "checkin"
  | "feedback"
  | "suggestion";

// ── app/api/admin/clubs/route.ts ──

export interface AdminClub {
  id: string;
  name: string | null;
  email: string | null;
  about: string | null;
  avatar_url: string | null;
  cover_url: string;
  category: string;
  established: string;
  president: string;
  owner_id: string | null;
  is_active: boolean;
  status: ClubStatus;
  status_reason: string | null;
  status_changed_at: string | null;
  faculty_coordinator: string | null;
  faculty_coordinator_id: string | null;
  faculty: { id: string; name: string | null; email: string } | null;
  leads: { name: string | null; email: string; role: string }[];
  members: number;
  events: number;
  events_done: number;
  created_at: string;
  owner: { email: string; full_name: string | null; is_active: boolean } | null;
}

// ── app/api/admin/dashboard/route.ts ──

export interface AdminDashboard {
  events: number;
  byStage: Partial<Record<Stage, number>>;
  toReview: number;
  resultsWaiting: number;
  clubs: number;
  students: number;
  registrations: number;
  registrations30d: number;
  /** Sum of fees of confirmed paid registrations, in rupees. */
  feesInr: number;
  byCategory: { category: string; events: number }[];
  upcoming: {
    id: string;
    name: string;
    start_datetime: string | null;
    club_name: string | null;
    category: string | null;
  }[];
}

// ── app/api/admin/registrations/route.ts ──

export interface AdminRegistration {
  id: string;
  name: string;
  email: string;
  roll_no: string | null;
  department: string | null;
  branch: string | null;
  year_of_study: number | null;
  section: string | null;
  phone: string | null;
  status: string;
  pass_type: string;
  registered_at: string;
  event_id: string;
  event_name: string;
  club_name: string | null;
  category: string | null;
  fee_inr: number;
  team: boolean;
}

// ── app/api/admin/students/route.ts ──

export interface AdminStudent {
  id: string;
  name: string;
  email: string;
  roll_no: string | null;
  branch: string | null;
  year_of_study: number | null;
  section: string | null;
  phone: string | null;
  registrations: number;
  is_active: boolean;
  created_at: string | null;
}

// ── app/api/admin/audit/route.ts ──

export interface AuditRow {
  id: string;
  actor_email: string | null;
  actor_role: string | null;
  action: string;
  entity: string;
  entity_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

// ── app/api/admin/categories/route.ts ──

export interface AdminCategory {
  slug: string;
  label: string;
  sort_order: number;
  is_active: boolean;
  events: number;
}

// ── app/api/admin/departments/route.ts ──

export interface Department {
  id: string;
  code: string;
  name: string;
  branch_codes: string[];
  is_active: boolean;
  events: number;
}

// ── app/api/admin/events/route.ts ──

export interface AdminEvent {
  id: string;
  name: string;
  description: string | null;
  theme: string | null;
  venue: string | null;
  start_datetime: string | null;
  end_datetime: string | null;
  status: string;
  hosted: string;
  event_type: string;
  estimated_participants: number | null;
  club_id: string | null;
  club_name: string | null;
  /** Go-live time; null = live as soon as approved. */
  publish_at: string | null;
  registrations: number;
  /** Lists the club sent after the event (Results tab / Excel upload). */
  attended: number;
  winners: number;
  created_at: string;
  // Lifecycle (supabase/migrations/20261208010000_event_lifecycle.sql)
  category: string | null;
  organising_department_id: string | null;
  submitted_at: string | null;
  review_feedback: string | null;
  results_status: string | null;
  archived_at: string | null;
  registration_opens_at: string | null;
  registration_closes_at: string | null;
}

// ── app/api/admin/users/route.ts ──

export interface AdminUserRow {
  id: string;
  email: string;
  full_name: string | null;
  role: string;
  is_active: boolean;
  created_at: string;
}

// ── app/api/events/[id]/winners/route.ts ──

export interface Winner {
  id: string;
  position: number;
  prize: string | null;
  name: string;
  roll_no?: string | null;
  team_name: string | null;
  branch?: string | null;
  year_of_study?: number | null;
  section?: string | null;
}

// ── app/api/events/[id]/attendance/route.ts ──

export interface Attendee {
  id: string;
  name: string;
  roll_no: string | null;
  email: string | null;
  participant_id: string | null;
  branch: string | null;
  year_of_study: number | null;
  section: string | null;
  created_at: string;
}

// ── app/api/events/[id]/teams/route.ts ──

export interface TeamMember {
  name: string | null;
  email: string;
  role: "leader" | "member";
  roll_no: string | null;
  branch: string | null;
  year_of_study: number | null;
}

export interface Team {
  id: string;
  name: string;
  /** Shown to the team's own members and the event's managers. */
  invite_code: string;
  leader_email: string;
  members: TeamMember[];
  /** Has at least team_min members. */
  complete: boolean;
}

export interface TeamsInfo {
  participation: "individual" | "team" | "both";
  team_min: number | null;
  team_max: number | null;
  /** Students: their team (or null). */
  mine: Team | null;
  /** Managers only: every team. */
  teams: Team[] | null;
}

// ── app/api/events/[id]/invites/route.ts ──

export interface TeamInvite {
  id: string;
  team_name: string;
  /** The invited student (sent) or who invited (received). */
  person: string;
  status: "pending" | "accepted" | "declined" | "cancelled";
}

// ── app/api/events/[id]/registration/route.ts ──

export interface RegistrationPass {
  id: string;
  name: string;
  ticket_class: string;
  price: number;
  inclusions: string[];
  remaining: number;
}

export interface MyRegistration {
  id: string;
  pass_type: string;
  registration_status: string;
  registration_date: string;
  ticket_id: string | null;
}

export interface RegistrationInfo {
  passes: RegistrationPass[];
  /** Seat limit for events without tickets; null = unlimited. */
  capacity: { limit: number | null; taken: number };
  registration: MyRegistration | null;
  /** Window, seats and year/branch rules for the caller. */
  check: RegistrationCheck;
  /** The signed-in student's details (roll, branch…) for the form. */
  profile: StudentProfile | null;
  /** May the caller cancel their registration, and until when. */
  cancellation: CancellationRule;
  /** Join link of an online event; only for confirmed registrants. */
  meeting_link: string | null;
}

// ── app/api/me/activity/route.ts ──

export type ActivityEvent = {
  id: string;
  name: string;
  club: string | null;
  category: string | null;
  date: string | null;
};

export interface ActivityProfile {
  student: {
    name: string;
    roll_no: string | null;
    email: string;
    department: string | null;
    branch: string | null;
    year_of_study: number | null;
  };
  attended: ActivityEvent[];
  competitions: ActivityEvent[];
  awards: (ActivityEvent & { position: string; prize: string | null })[];
  certificates: {
    id: string;
    serial: string;
    kind: string;
    event: string;
    issued_at: string | null;
  }[];
  clubs: { name: string; role: string; since: string | null }[];
  volunteering: (ActivityEvent & { duty: string })[];
  leadership: { title: string; where: string; date: string | null }[];
}

// ── app/api/me/teams/route.ts ──

export interface MyTeam {
  team_id: string;
  team_name: string;
  role: "leader" | "member";
  members: number;
  event_id: string;
  event_name: string;
  start_datetime: string | null;
  team_min: number | null;
  team_max: number | null;
}

export interface MyInvite {
  id: string;
  event_id: string;
  event_name: string;
  team_name: string;
}

// ── app/api/me/registrations/route.ts ──

export interface MyRegistrationRow {
  id: string;
  event_id: string;
  status: "confirmed" | "pending" | "waitlist" | "rejected";
  registered_at: string | null;
  pass: string | null;
  checked_in_at: string | null;
  feedback_given: boolean;
  cancellation: CancellationRule;
  team: { id: string; name: string; members: number } | null;
  event: {
    id: string;
    name: string;
    start_datetime: string | null;
    end_datetime: string | null;
    venue: string | null;
    city: string | null;
    status: string | null;
    cancelled: boolean;
    club: string | null;
    /** Join link of an online event; only when confirmed. */
    meeting_link: string | null;
  };
}

// ── app/api/me/dashboard/route.ts ──

export interface StudentDashboard {
  student: {
    name: string;
    roll_no: string | null;
    department: string | null;
    branch: string | null;
    year_of_study: number | null;
  };
  has_interests: boolean;
  today: ExploreEvent[];
  registered: ExploreEvent[];
  upcoming: ExploreEvent[];
  deadlines: ExploreEvent[];
  suggested: ExploreEvent[];
  certificates: {
    id: string;
    kind: string;
    issued_at: string | null;
    event_name: string;
  }[];
  invites: { event_id: string; event_name: string }[];
  /** null = could not be read just now (shown as a dash, never as 0). */
  summary: {
    registered: number | null;
    attended: number | null;
    certificates: number | null;
    clubs: number;
  };
}
