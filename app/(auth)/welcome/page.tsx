import Link from "next/link";
import { GraduationCap, Landmark, Users } from "lucide-react";
import { OrganizerFrame } from "@/components/organizer/OrganizerFrame";
import { Brand } from "@/components/organizer/PortalAuth";
import { RealLoginLinks, RoleLoginButton } from "@/components/demo/DemoButtons";

export const metadata = {
  title: "Welcome — EMS.MLRIT",
  description: "Choose your role to get started with EMS.",
};

const ROLES = [
  {
    id: "student",
    title: "Student",
    blurb: "Join events, grab passes and stay in the loop with campus clubs.",
    icon: GraduationCap,
    role: "student",
    signup: "/signup/student",
    login: "/login/student",
  },
  {
    id: "admin",
    title: "College Admin",
    blurb: "Approve club events and keep the institution calendar on track.",
    icon: Landmark,
    role: "admin",
    signup: null,
    login: "/login/admin",
  },
  {
    id: "club",
    title: "Club Admin",
    blurb: "Run your club's events, registrations, tickets and reports.",
    icon: Users,
    role: "club",
    // Club accounts are created by the admin.
    signup: null,
    login: "/login/club",
  },
] as const;

/** Role picker: where each kind of user signs in. */
export default function WelcomePage() {
  return (
    <OrganizerFrame>
      <div className="og-auth">
        <Brand />
        <div className="flex w-full flex-col items-center">
          <h1 className="og-auth-title og-rise">
            Welcome to <em>EMS</em>
          </h1>
          <p
            className="og-sub og-rise mt-3 text-center !text-sm"
            style={{ ["--i" as string]: 1 }}
          >
            Choose your role to get started with our platform
          </p>
          <ul className="og-roles">
            {ROLES.map((r, i) => {
              const Icon = r.icon;
              return (
                <li
                  key={r.id}
                  className="og-role og-rise"
                  style={{ ["--i" as string]: i + 2 }}
                >
                  <span className="og-role-orb" aria-hidden>
                    <Icon className="size-7" strokeWidth={1.6} />
                  </span>
                  <h2>{r.title}</h2>
                  <p>{r.blurb}</p>
                  <div className="og-role-actions">
                    <RoleLoginButton
                      role={r.role}
                      href={r.login}
                      className="og-btn og-btn--sm"
                    >
                      Login
                      <span className="sr-only"> as {r.title}</span>
                    </RoleLoginButton>
                    {r.signup && (
                      <Link
                        href={r.signup}
                        className="og-ghost h-7 rounded-[7px] px-3 text-xs"
                      >
                        Sign up
                        <span className="sr-only"> as {r.title}</span>
                      </Link>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <RealLoginLinks />
        </div>
      </div>
    </OrganizerFrame>
  );
}
