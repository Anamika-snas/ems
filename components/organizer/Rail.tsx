"use client";

import type React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { LogIn, LogOut } from "lucide-react";
import type { LucideIcon } from "lucide-react";

export type RailItem = {
  id: string;
  label: string;
  icon: LucideIcon;
  /** Link target, or… */
  href?: string;
  /** …a click handler (in-page sections). */
  onClick?: () => void;
};

/**
 * Narrow icon rail on the left (a bottom bar on phones). Labels show as
 * tooltips, or under each icon with `labels`; the active item gets a
 * glowing edge marker.
 */
export function Rail({
  items,
  activeId,
  top,
  homeHref = "/club",
  homeLabel = "Your events",
  profileHref = "/club/profile",
  labels = false,
}: {
  items: RailItem[];
  activeId: string;
  /** Optional element above the nav (e.g. a back link). */
  top?: React.ReactNode;
  homeHref?: string;
  homeLabel?: string;
  profileHref?: string;
  /** Show a small text label under each icon. */
  labels?: boolean;
}) {
  const { data: session, status } = useSession();
  const name = session?.user?.name ?? "Account";
  const onProfile = usePathname() === profileHref;

  return (
    <nav
      className={`og-rail ${labels ? "og-rail--labels" : ""}`}
      aria-label="Main"
    >
      <Link href={homeHref} aria-label={homeLabel} className="og-rail-mark" />
      {top}
      <div className="og-rail-nav">
        {items.map((item) => {
          const Icon = item.icon;
          const current = item.id === activeId ? "page" : undefined;
          const inner = (
            <>
              <Icon className="size-[18px]" aria-hidden />
              {labels ? (
                <span className="og-rail-label">{item.label}</span>
              ) : (
                <span className="og-tip">{item.label}</span>
              )}
            </>
          );
          return item.href ? (
            <Link
              key={item.id}
              href={item.href}
              aria-label={labels ? undefined : item.label}
              aria-current={current}
              className="og-rail-btn"
            >
              {inner}
            </Link>
          ) : (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              aria-label={labels ? undefined : item.label}
              aria-current={current}
              className="og-rail-btn"
            >
              {inner}
            </button>
          );
        })}
      </div>
      {status === "authenticated" && (
        <button
          type="button"
          onClick={() => signOut({ callbackUrl: "/login" })}
          aria-label={labels ? undefined : "Log out"}
          className="og-rail-btn"
        >
          <LogOut className="size-[17px]" aria-hidden />
          {labels ? (
            <span className="og-rail-label">Log out</span>
          ) : (
            <span className="og-tip">Log out</span>
          )}
        </button>
      )}
      {status === "authenticated" ? (
        <Link
          href={profileHref}
          aria-label={`${name} — profile`}
          aria-current={onProfile ? "page" : undefined}
          className="og-avatar mt-1"
          title={name}
        >
          {session?.user?.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={session.user.image} alt="" />
          ) : (
            name.charAt(0).toUpperCase()
          )}
        </Link>
      ) : (
        <Link
          href="/login"
          aria-label={labels ? undefined : "Log in"}
          className="og-rail-btn"
        >
          <LogIn className="size-[17px]" aria-hidden />
          {labels ? (
            <span className="og-rail-label">Login</span>
          ) : (
            <span className="og-tip">Log in</span>
          )}
        </Link>
      )}
    </nav>
  );
}
