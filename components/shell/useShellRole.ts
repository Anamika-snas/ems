"use client";

import { useSession } from "next-auth/react";
import {
  useUserRoleState,
  type UserRole,
} from "@/components/discover/useUserRole";
import { useDemoRole } from "@/lib/demo";

export type ShellRole = UserRole | "guest";

/** Signed-in role, else the click-through demo role, else "guest". */
export function useShellRole(): ShellRole {
  const { data: session, status } = useSession();
  const demo = useDemoRole();
  const { role } = useUserRoleState(
    status === "authenticated" ? session?.user?.email : null
  );
  if (status === "authenticated") return role ?? "guest";
  return demo ?? "guest";
}

export const HOME_OF: Record<ShellRole, string> = {
  guest: "/discover",
  student: "/discover",
  club: "/club",
  admin: "/admin",
  faculty: "/faculty",
};

export const PROFILE_OF: Record<ShellRole, string> = {
  guest: "/login/student",
  student: "/user/profile",
  club: "/club/profile",
  admin: "/admin?tab=account",
  faculty: "/faculty#account",
};

export const ROLE_LABEL: Record<ShellRole, string> = {
  guest: "Guest",
  student: "Student",
  club: "Club admin",
  admin: "College admin",
  faculty: "Faculty",
};
