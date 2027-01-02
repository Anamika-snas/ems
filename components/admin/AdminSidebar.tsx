"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { signOut } from "next-auth/react";
import { CalendarDays, ChevronRight, LogOut } from "lucide-react";
import { ADMIN_GROUPS, QUEUES, findTab, type QueueKey } from "@/lib/admin/nav";
import { useApi } from "./kit";

type Queues = { queues: Record<QueueKey, number | null> };

/**
 * The admin's one menu on laptops and wider; smaller screens keep the rail
 * and the section picker (see .adm-side in season-sky.css). One group is
 * open at a time, and a number shows what waits for a decision.
 */
export function AdminSidebar() {
  const path = usePathname();
  const q = useSearchParams();
  const current = path === "/admin" ? findTab(q.get("tab")).tab : null;
  const { data } = useApi<Queues>("/api/admin/overview", { every: 60_000 });
  const waiting = (tabs: string[]) =>
    QUEUES.filter((x) => tabs.includes(x.tab)).reduce(
      (n, x) => n + (data?.queues[x.key] ?? 0),
      0
    );

  return (
    <nav aria-label="Admin" className="adm-side">
      <Link href="/admin" className="adm-brand">
        <i className="og-rail-mark" aria-hidden />
        EMS Admin
      </Link>
      <div className="adm-groups">
        {ADMIN_GROUPS.map((g) => (
          <details
            key={g.id}
            name="admin-nav"
            open={g.tabs.some((t) => t.tab === current)}
          >
            <summary>
              <ChevronRight className="size-4 shrink-0" aria-hidden />
              <span className="flex-1">{g.label}</span>
              <Count n={waiting(g.tabs.map((t) => t.tab))} />
            </summary>
            <ul>
              {g.tabs.map((t) => (
                <li key={t.tab}>
                  <Link
                    href={`/admin?tab=${t.tab}`}
                    aria-current={t.tab === current ? "page" : undefined}
                  >
                    <span className="flex-1">{t.label}</span>
                    <Count n={waiting([t.tab])} />
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        ))}
      </div>
      <div className="adm-foot">
        <Link
          href="/calendar"
          aria-current={path?.startsWith("/calendar") ? "page" : undefined}
        >
          <CalendarDays className="size-4" aria-hidden /> Calendar
        </Link>
        <button
          type="button"
          onClick={() => signOut({ callbackUrl: "/login" })}
        >
          <LogOut className="size-4" aria-hidden /> Log out
        </button>
      </div>
    </nav>
  );
}

function Count({ n }: { n: number }) {
  if (!n) return null;
  return (
    <span className="adm-count">
      {n}
      <span className="sr-only"> waiting</span>
    </span>
  );
}
