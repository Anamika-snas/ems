import type React from "react";
import type { Metadata } from "next";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { Outfit } from "next/font/google";
import "@/components/dashboard/dashboard.css";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { RoleGate } from "@/components/discover/RoleGate";

export const metadata: Metadata = {
  title: "Dashboard | EMS",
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
  const session = await getServerSession(authOptions);

  if (!session?.user) {
    // Signed-out visitors go to sign-in rather than silently home.
    redirect("/register?callbackUrl=/dashboard");
  }

  // Student dashboard: clubs, faculty and the admin go to their own home.
  return (
    <div className={outfit.variable}>
      <RoleGate allow={["student"]}>{children}</RoleGate>
    </div>
  );
}
