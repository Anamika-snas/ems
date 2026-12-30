"use client";

import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { RoleGate } from "@/components/discover/RoleGate";
import { StudentRailShell } from "@/components/student/StudentRailShell";
import { ProfileView } from "@/components/student/ProfileView";

/** Old ?tab=certificates links now live at /certificates. */
function LegacyTabRedirect() {
  const tab = useSearchParams().get("tab");
  const router = useRouter();
  useEffect(() => {
    if (tab === "certificates") router.replace("/certificates");
  }, [tab, router]);
  return null;
}

export default function Profile() {
  return (
    <RoleGate allow={["student"]}>
      <Suspense>
        <LegacyTabRedirect />
      </Suspense>
      <StudentRailShell
        title="Profile"
        sub="Your details, interests and password."
      >
        <ProfileView />
      </StudentRailShell>
    </RoleGate>
  );
}
