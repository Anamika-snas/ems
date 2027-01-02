import type React from "react";
import { Host_Grotesk } from "next/font/google";

// The landing page's face. Variable font on purpose: fixed
// weight lists get Google "l/font?kit=" URLs that Turbopack can't load.
const host = Host_Grotesk({
  subsets: ["latin"],
  weight: "variable",
  variable: "--font-host",
});

export const metadata = {
  title: "Sign in — EMS.MLRIT",
  description: "Sign in or create your EMS.MLRIT account.",
};

/**
 * Standalone frame for sign-in / sign-up: no app navigation before
 * authentication.
 */
export default function AuthLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <main id="main" tabIndex={-1} className={`${host.variable} outline-none`}>
      {children}
    </main>
  );
}
