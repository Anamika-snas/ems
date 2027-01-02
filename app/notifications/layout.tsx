import type React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ShowcaseFrame } from "@/components/discover/ShowcaseFrame";
import { getSessionUser } from "@/lib/backend";
import { RoleGate } from "@/components/discover/RoleGate";

export const metadata: Metadata = {
  title: "Notifications — EMS.MLRIT",
  description: "Your event notifications",
};

export default async function NotificationsLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  if (!(await getSessionUser())) {
    // Signed-out visitors go to sign-in rather than silently home.
    redirect("/login?callbackUrl=/notifications");
  }

  // Built from the student's own registrations.
  return (
    <ShowcaseFrame>
      <RoleGate allow={["student"]}>{children}</RoleGate>
    </ShowcaseFrame>
  );
}
