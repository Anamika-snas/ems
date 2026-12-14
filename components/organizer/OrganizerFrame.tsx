import type React from "react";
import "@/components/organizer/organizer.css";
import "@/components/organizer/organizer-theme.css";

/**
 * Backdrop + type for every screen in the app frame (workspace, student
 * pages and the sign-in screens). Type is Geist Sans, loaded once in the
 * root layout. Light or dark follows the app theme (<html class="light|
 * dark">), see organizer-theme.css.
 */
export function OrganizerFrame({ children }: { children: React.ReactNode }) {
  return <div className="og">{children}</div>;
}
