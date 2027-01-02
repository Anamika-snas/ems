import type React from "react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Events — EMS.MLRIT",
  description:
    "Find workshops, hackathons, fests and club events at MLRIT and register.",
};

export default function EventsLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
