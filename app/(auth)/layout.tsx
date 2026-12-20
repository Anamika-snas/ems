import type React from "react";

export const metadata = {
  title: "Sign in — EMS.MLRIT",
  description: "Sign in or create your EMS.MLRIT account.",
};

/**
 * Standalone frame for sign-in / sign-up: no app navigation before
 * authentication. The page draws its own full-screen animated scene.
 */
export default function AuthLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <>{children}</>;
}
