import type React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Outfit } from "next/font/google";
import "@/components/dashboard/dashboard.css";
import { getSessionUser } from "@/lib/backend";
import { RoleGate } from "@/components/discover/RoleGate";

export const metadata: Metadata = {
  title: "Dashboard — EMS.MLRIT",
  description: "Your personal event dashboard",
};

// Variable font on purpose: fixed weight lists get Google "l/font?kit=" URLs
// that Turbopack can't load ("queries have exactly one entry").
const outfit = Outfit({
  subsets: ["latin"],
  weight: "variable",
  variable: "--font-pd",
});

/**
 * The dashboard has its own full-screen frame (curved rail + top bar), so it
 * skips the shared ShowcaseFrame sidebar.
 */
export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  if (!(await getSessionUser())) {
    // Signed-out visitors go to sign-in rather than silently home.
    redirect("/login?callbackUrl=/dashboard");
  }

  // Student dashboard: clubs, faculty and the admin go to their own home.
  return (
    <div className={outfit.variable}>
      <RoleGate allow={["student"]}>{children}</RoleGate>
    </div>
  );
}
