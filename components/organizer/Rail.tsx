"use client";

import type React from "react";
import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import * as Dialog from "@radix-ui/react-dialog";
import { Ellipsis, LogIn, LogOut, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useReturnFocus } from "@/components/ui/dialog";

export type RailItem = {
  id: string;
  label: string;
  icon: LucideIcon;
  /** Link target, or… */
  href?: string;
  /** …a click handler (in-page sections). */
  onClick?: () => void;
};

/** How many of `total` items fit a phone bar; the rest go behind "More". */
export const barSize = (total: number, slots: number) =>
  total <= slots ? total : slots - 1;

/**
 * Narrow icon rail on the left (a bottom bar on phones). Labels show as
 * tooltips, or under each icon with `labels`; the active item gets a
 * glowing edge marker. Phones have room for five entries: a longer menu keeps
 * its first ones in the bar and lists the rest in a sheet.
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
  // The app frame, while the sheet is open (its theme tokens live there).
  const [sheet, setSheet] = useState<HTMLElement | null>(null);
  const returnFocus = useReturnFocus();
  const inBar = barSize(items.length, top ? 4 : 5);
  const rest = items.slice(inBar);

  const entry = (item: RailItem, className: string, over?: boolean) => {
    const Icon = item.icon;
    const props = {
      "aria-label": labels ? undefined : item.label,
      "aria-current": item.id === activeId ? ("page" as const) : undefined,
      "data-over": over || undefined,
      className,
      onClick: () => {
        setSheet(null);
        item.onClick?.();
      },
    };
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
      <Link key={item.id} href={item.href} {...props}>
        {inner}
      </Link>
    ) : (
      <button key={item.id} type="button" {...props}>
        {inner}
      </button>
    );
  };

  return (
    <nav
      className={`og-rail ${labels ? "og-rail--labels" : ""}`}
      aria-label="Main"
    >
      <Link href={homeHref} aria-label={homeLabel} className="og-rail-mark" />
      {top}
      <div className="og-rail-nav">
        {items.map((item, i) => entry(item, "og-rail-btn", i >= inBar))}
        {rest.length > 0 && (
          <button
            type="button"
            className="og-rail-btn og-rail-more"
            aria-haspopup="dialog"
            aria-expanded={!!sheet}
            aria-current={
              rest.some((item) => item.id === activeId) ? "true" : undefined
            }
            onClick={(e) =>
              setSheet(e.currentTarget.closest<HTMLElement>(".og"))
            }
          >
            <Ellipsis className="size-[18px]" aria-hidden />
            <span className="og-rail-label">More</span>
          </button>
        )}
      </div>
      <Dialog.Root open={!!sheet} onOpenChange={(o) => !o && setSheet(null)}>
        <Dialog.Portal container={sheet}>
          <Dialog.Overlay className="og-sheet-back" />
          <Dialog.Content
            className="og-sheet"
            aria-describedby={undefined}
            {...returnFocus}
          >
            <div className="flex items-center justify-between">
              <Dialog.Title className="og-h2">More</Dialog.Title>
              <Dialog.Close className="st-icon" aria-label="Close">
                <X className="size-5" aria-hidden />
              </Dialog.Close>
            </div>
            <nav aria-label="More pages" className="og-sheet-grid">
              {rest.map((item) => entry(item, "og-sheet-item"))}
            </nav>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      {status === "authenticated" && (
        <button
          type="button"
          onClick={() => signOut({ callbackUrl: "/login" })}
          aria-label={labels ? undefined : "Log out"}
          className="og-rail-btn og-rail-account"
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
          className="og-rail-btn og-rail-account"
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
