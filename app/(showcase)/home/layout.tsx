import type React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getMyRole, getSessionUser } from "@/lib/backend";

export const metadata: Metadata = {
  title: "Club Event Dashboard",
  description: "Event management dashboard",
  generator: "v0.app",
};

export default async function HomeLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  if ((await getSessionUser()) && (await getMyRole()) === "club") {
    redirect("/club");
  }

  return children;
}
