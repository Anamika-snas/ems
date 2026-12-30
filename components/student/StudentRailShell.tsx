import type React from "react";
import { Page } from "@/components/shell/Page";

/** Page title + content for the student's own pages (frame comes from AppShell). */
export function StudentRailShell({
  title,
  sub,
  children,
}: {
  title: string;
  sub?: string;
  children: React.ReactNode;
}) {
  return (
    <Page title={title} sub={sub}>
      <div className="min-w-0">{children}</div>
    </Page>
  );
}
