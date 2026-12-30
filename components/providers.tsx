"use client";
// app/providers.tsx

import { useEffect, useRef } from "react";
import { SessionProvider, useSession } from "next-auth/react";
import { forgetMyRole } from "@/components/discover/useUserRole";
import { ThemeProvider } from "@/components/theme-provider";
import { clearSessionState } from "@/lib/session-state";

/**
 * Pages keep what they loaded in memory (lib/session-state). When someone
 * else signs in, or this person signs out in another tab, that memory is
 * emptied and the page reloads.
 */
function ForgetOnAccountChange() {
  const { data: session, status } = useSession();
  const user = session?.user?.id ?? null;
  const last = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (status === "loading") return;
    const before = last.current;
    last.current = user;
    if (before === undefined || before === user) return;
    forgetMyRole();
    clearSessionState();
    // From one account to another or to signed out: start clean.
    if (before !== null) window.location.reload();
  }, [status, user]);
  return null;
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <ForgetOnAccountChange />
      <ThemeProvider>{children}</ThemeProvider>
    </SessionProvider>
  );
}
