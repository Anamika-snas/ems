"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CalendarPlus } from "lucide-react";
import { clubApi } from "@/components/club/clubApi";
import {
  OverviewBoard,
  type OverviewData,
} from "@/components/club/overview/OverviewBoard";
import { useSessionState } from "@/lib/session-state";

function Skeleton() {
  return (
    <div role="status" aria-label="Loading your dashboard">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="og-skel h-32 rounded-xl" />
        ))}
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-12">
        <div className="og-skel h-80 rounded-xl lg:col-span-8" />
        <div className="og-skel h-80 rounded-xl lg:col-span-4" />
      </div>
    </div>
  );
}

/** Club dashboard home: widgets counted from the club's own records. */
export default function ClubOverviewPage() {
  const [data, setData] = useSessionState<OverviewData | null>(
    "club:overview",
    null
  );
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    clubApi<OverviewData>("/api/club/overview")
      .then(setData)
      .catch((e: Error) => setError(e.message));
  }, [setData]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(load, [load]);

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.02em]">
            Overview
          </h1>
          <p className="mt-1 text-sm text-[var(--og-muted)]">
            Your club at a glance.
          </p>
        </div>
        <Link href="/club/event/create" className="og-btn h-10 px-4">
          <CalendarPlus className="size-4" aria-hidden />
          Create event
        </Link>
      </div>

      {error ? (
        <div
          role="alert"
          className="og-note og-note--info flex items-center justify-between gap-3 p-4 text-sm"
        >
          {error}
          <button type="button" className="og-ghost h-9 px-3" onClick={load}>
            Try again
          </button>
        </div>
      ) : data ? (
        <OverviewBoard data={data} />
      ) : (
        <Skeleton />
      )}
    </div>
  );
}
