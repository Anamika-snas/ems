"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import {
  Award,
  Bell,
  CalendarCheck,
  LogIn,
  Lightbulb,
  LogOut,
  Search,
  Star,
  Trophy,
  UserRound,
} from "lucide-react";
import { useEvents } from "@/components/discover/useEvents";
import { formatEventDate } from "@/components/discover/types";
import { Poster } from "./Poster";
import { useUserRole } from "@/components/discover/useUserRole";
import { ThemeButton } from "@/components/shell/ThemeButton";
import {
  PROFILE_OF,
  ROLE_LABEL,
  useShellRole,
} from "@/components/shell/useShellRole";

/** Event search with an inline result list (keyboard: ↑ ↓ Enter Esc). */
function SearchBox() {
  const router = useRouter();
  const ids = useId();
  const { events } = useEvents({ approvedOnly: true });
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);

  const hits = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return [];
    return events
      .filter(
        (e) =>
          e.name.toLowerCase().includes(t) ||
          e.club?.name.toLowerCase().includes(t)
      )
      .slice(0, 6);
  }, [events, q]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const go = (href: string) => {
    setOpen(false);
    setQ("");
    router.push(href);
  };

  return (
    <div ref={box} className="st-search" data-open={open && !!q.trim()}>
      <label htmlFor={`${ids}-q`} className="sr-only">
        Search events
      </label>
      <Search className="size-4" aria-hidden />
      <input
        id={`${ids}-q`}
        type="search"
        role="combobox"
        aria-expanded={open && hits.length > 0}
        aria-controls={`${ids}-list`}
        aria-activedescendant={
          open && hits[active] ? `${ids}-o${active}` : undefined
        }
        autoComplete="off"
        placeholder="Search events or clubs"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((a) => Math.min(a + 1, hits.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
          } else if (e.key === "Escape") {
            setOpen(false);
            e.currentTarget.blur();
          } else if (e.key === "Enter") {
            e.preventDefault();
            if (hits[active]) go(`/events/${hits[active].id}`);
            else if (q.trim()) go(`/events?q=${encodeURIComponent(q.trim())}`);
          }
        }}
      />
      {open && q.trim() && (
        <div id={`${ids}-list`} role="listbox" className="st-results">
          {hits.map((e, i) => (
            <Link
              key={e.id}
              id={`${ids}-o${i}`}
              role="option"
              aria-selected={i === active}
              data-active={i === active}
              href={`/events/${e.id}`}
              onClick={() => setOpen(false)}
            >
              <span className="st-thumb">
                <Poster event={e} />
              </span>
              <span className="min-w-0">
                <span className="block truncate font-medium">{e.name}</span>
                <span className="block truncate text-[11px] text-[var(--og-muted)]">
                  {e.club?.name ?? "Club event"} ·{" "}
                  {formatEventDate(e.start_datetime)}
                </span>
              </span>
            </Link>
          ))}
          {hits.length === 0 && (
            <p className="px-3 py-4 text-center text-xs text-[var(--og-muted)]">
              No events match “{q.trim()}”.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function AccountMenu() {
  const { data: session, status } = useSession();
  const role = useShellRole();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (
        e instanceof KeyboardEvent
          ? e.key === "Escape"
          : !wrap.current?.contains(e.target as Node)
      )
        setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  if (status !== "authenticated") {
    return (
      <Link href="/login" className="og-btn og-btn--sm">
        <LogIn className="size-3.5" aria-hidden />
        Login
      </Link>
    );
  }

  const name = session?.user?.name ?? ROLE_LABEL[role];
  const items = [
    { href: PROFILE_OF[role], label: "Profile", icon: UserRound },
    ...(role === "student"
      ? [
          { href: "/bookings", label: "My registrations", icon: CalendarCheck },
          { href: "/certificates", label: "Certificates", icon: Award },
          { href: "/activity", label: "Activity profile", icon: Trophy },
          { href: "/feedback", label: "Feedback", icon: Star },
          { href: "/suggest", label: "Suggest an event", icon: Lightbulb },
        ]
      : []),
  ];
  const leave = () => signOut({ callbackUrl: "/login" });

  return (
    <div ref={wrap} className="relative">
      <button
        type="button"
        className="og-avatar"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account menu for ${name}`}
        onClick={() => setOpen((o) => !o)}
      >
        {session?.user?.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={session.user.image} alt="" />
        ) : (
          name.charAt(0).toUpperCase()
        )}
      </button>
      {open && (
        <div role="menu" className="st-menu og-rise">
          <p className="truncate px-2.5 pb-2 pt-1 text-xs text-[var(--og-muted)]">
            {session?.user?.email}
          </p>
          {items.map(({ href, label, icon: Icon }) => (
            <Link
              key={label}
              href={href}
              role="menuitem"
              onClick={() => setOpen(false)}
            >
              <Icon className="size-4 text-[var(--og-muted)]" aria-hidden />
              {label}
            </Link>
          ))}
          <button type="button" role="menuitem" onClick={leave}>
            <LogOut className="size-4 text-[var(--og-muted)]" aria-hidden />
            Log out
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Unread count on the bell: stored notifications plus college and club
 * notices. Refreshed on page changes, when the page says something was
 * read ("ems:notifications"), and every minute while visible.
 */
function NotificationBell({ signedIn }: { signedIn: boolean }) {
  const path = usePathname();
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    if (!signedIn) return;
    let off = false;
    const load = async () => {
      if (document.visibilityState !== "visible") return;
      const get = (url: string) =>
        fetch(url, { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null);
      const [mine, notices] = await Promise.all([
        get("/api/me/notifications?count=1"),
        get("/api/announcements"),
      ]);
      if (off) return;
      const list: { read?: boolean }[] = notices?.data?.announcements ?? [];
      setUnread((mine?.data?.unread ?? 0) + list.filter((a) => !a.read).length);
    };
    void load();
    const t = setInterval(load, 60_000);
    window.addEventListener("ems:notifications", load);
    return () => {
      off = true;
      clearInterval(t);
      window.removeEventListener("ems:notifications", load);
    };
  }, [signedIn, path]);
  return (
    <Link
      href="/notifications"
      className="st-icon"
      aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
    >
      <Bell className="size-[18px]" aria-hidden />
      {unread > 0 && (
        <span
          aria-hidden
          className="absolute right-0.5 top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-[#6d5ee8] px-1 text-[10px] font-semibold leading-none text-white"
        >
          {unread > 99 ? "99+" : unread}
        </span>
      )}
    </Link>
  );
}

/** App top bar (all roles): brand, event search, notifications, account. Navigation lives in the rail. */
export function TopBar() {
  const { data: session } = useSession();
  const role = useUserRole(session?.user?.email);
  // Notifications come from a student's own registrations.
  const showBell = !session?.user || role === "student";
  return (
    <header className="st-top">
      <Link href="/discover" className="st-logo" aria-label="EMS home">
        <i aria-hidden />
        <span>
          EMS<span className="text-[var(--og-dim)]">.MLRIT</span>
        </span>
      </Link>
      <SearchBox />
      <ThemeButton />
      {showBell && <NotificationBell signedIn={!!session?.user} />}
      <AccountMenu />
    </header>
  );
}
