"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Award,
  Bell,
  BellOff,
  CalendarClock,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Lightbulb,
  Mail,
  Megaphone,
  RefreshCw,
  Star,
  Ticket,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import type { NotificationKind } from "@/types/api";
import { send, useApi } from "@/components/admin/kit";
import { ErrorState } from "@/components/discover/LoadStates";
import { useAnnouncements } from "@/components/announcements/AnnouncementFeed";
import { ComputedNotifications } from "./ComputedNotifications";

type Stored = {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  href: string | null;
  read_at: string | null;
  created_at: string;
};
type Item = {
  id: string;
  from: "stored" | "notice";
  kind: NotificationKind | "notice";
  title: string;
  body: string;
  meta: string | null;
  href: string | null;
  read: boolean;
  at: string;
};

const ICON: Record<Item["kind"], LucideIcon> = {
  registration: Ticket,
  reminder: Clock,
  deadline: CalendarClock,
  event_change: RefreshCw,
  new_event: CalendarPlus,
  recruitment: UsersRound,
  certificate: Award,
  team_invite: UsersRound,
  checkin: CheckCircle2,
  feedback: Star,
  suggestion: Lightbulb,
  notice: Megaphone,
};

const GROUPS = [
  ["all", "All", Bell],
  ["unread", "Unread", Mail],
  ["events", "Events", Ticket],
  ["clubs", "Clubs and notices", Megaphone],
] as const;
type Group = (typeof GROUPS)[number][0];
const CLUB_KINDS = new Set<Item["kind"]>(["recruitment", "notice"]);

const PAGE = 30;
const fmt = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
});

/** Stored notifications and college / club notices in one list. */
export function NotificationCentre() {
  const api = useApi<{ available: boolean; notifications: Stored[] }>(
    "/api/me/notifications"
  );
  const notices = useAnnouncements();
  const [group, setGroup] = useState<Group>("all");
  const [shown, setShown] = useState(PAGE);

  // Opening the page can add reminders: let the bell count them.
  useEffect(() => {
    if (api.data) window.dispatchEvent(new Event("ems:notifications"));
  }, [api.data]);

  const items = useMemo<Item[]>(() => {
    const stored = (api.data?.notifications ?? []).map((n) => ({
      id: n.id,
      from: "stored" as const,
      kind: n.kind,
      title: n.title,
      body: n.body,
      meta: null,
      href: n.href,
      read: !!n.read_at,
      at: n.created_at,
    }));
    const posted = (notices.list ?? []).map((a) => ({
      id: a.id,
      from: "notice" as const,
      kind: "notice" as const,
      title: a.title,
      body: a.body,
      meta: [a.club_name ?? "College", a.event_name]
        .filter(Boolean)
        .join(" · "),
      href: a.event_id ? `/events/${a.event_id}` : null,
      read: !!a.read,
      at: a.publish_at ?? a.created_at,
    }));
    return [...stored, ...posted].sort(
      (a, b) => Date.parse(b.at) - Date.parse(a.at)
    );
  }, [api.data, notices.list]);

  const unread = items.filter((i) => !i.read);
  const inGroup = (g: Group) =>
    items.filter((i) =>
      g === "unread"
        ? !i.read
        : g === "events"
          ? !CLUB_KINDS.has(i.kind)
          : g === "clubs"
            ? CLUB_KINDS.has(i.kind)
            : true
    );
  const list = inGroup(group);

  const mark = async (which: Item[], read: boolean) => {
    const ids = (from: Item["from"]) =>
      which.filter((i) => i.from === from).map((i) => i.id);
    const stored = ids("stored");
    const posted = read ? ids("notice") : [];
    // Show it at once; a failed save puts the server's answer back.
    api.setData(
      (d) =>
        d && {
          ...d,
          notifications: d.notifications.map((n) =>
            stored.includes(n.id)
              ? { ...n, read_at: read ? new Date().toISOString() : null }
              : n
          ),
        }
    );
    notices.setList(
      (l) =>
        l?.map((a) => (posted.includes(a.id) ? { ...a, read: true } : a)) ??
        null
    );
    const res = await Promise.all([
      stored.length
        ? send("/api/me/notifications", "PATCH", { ids: stored, read })
        : { ok: true },
      // The route takes up to 100 at a time.
      ...Array.from({ length: Math.ceil(posted.length / 100) }, (_, i) =>
        send("/api/announcements/read", "POST", {
          ids: posted.slice(i * 100, (i + 1) * 100),
        })
      ),
    ]);
    if (res.some((r) => !r.ok)) {
      void api.reload();
      void notices.reload();
    }
    window.dispatchEvent(new Event("ems:notifications"));
  };

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 max-md:gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold leading-tight tracking-[-0.02em] sm:text-[28px]">
            Notifications
          </h1>
          <p className="mt-1.5 text-sm text-[var(--og-muted)]" role="status">
            {api.data?.available
              ? unread.length
                ? `${unread.length} unread`
                : notices.list
                  ? "You've read everything."
                  : " "
              : " "}
          </p>
        </div>
        {api.data?.available && unread.length > 0 && (
          <button
            type="button"
            className="dz-btn dz-btn--ghost"
            onClick={() => mark(unread, true)}
          >
            Mark all as read
          </button>
        )}
      </div>

      {api.error && !api.data ? (
        <ErrorState
          title="Notifications didn't load"
          message={api.error}
          onRetry={api.reload}
        />
      ) : !api.data ? (
        <div
          role="status"
          aria-label="Loading notifications"
          className="grid gap-3"
        >
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="og-skel h-16" />
          ))}
        </div>
      ) : !api.data.available ? (
        <ComputedNotifications />
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-12">
          {/* A row that scrolls on phones, a side list from `lg` up. */}
          <div
            role="group"
            aria-label="Show"
            className="og-paper flex min-w-0 gap-1 overflow-x-auto p-2 [scrollbar-width:none] max-md:p-1 lg:col-span-3 lg:flex-col"
          >
            {GROUPS.map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                aria-pressed={group === id}
                onClick={() => {
                  setGroup(id);
                  setShown(PAGE);
                }}
                className={`flex h-10 shrink-0 items-center gap-2.5 rounded-lg px-3 text-sm max-md:h-11 max-md:gap-1.5 whitespace-nowrap focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--og-violet-2)] ${
                  group === id
                    ? "bg-[var(--og-line)] font-semibold"
                    : "text-[var(--og-muted)] hover:bg-[var(--og-paper-2)]"
                }`}
              >
                <Icon
                  className="size-4 shrink-0 text-[var(--og-violet-2)]"
                  aria-hidden
                />
                {label}
                <span className="ml-auto pl-1 text-xs tabular-nums">
                  {inGroup(id).length}
                </span>
              </button>
            ))}
          </div>
          <div className="flex min-w-0 flex-col gap-4 lg:col-span-9">
            {notices.error && !notices.list && (
              <p role="alert" className="og-note og-note--err">
                College and club notices didn&apos;t load.
                <button
                  type="button"
                  onClick={notices.reload}
                  className="ml-auto underline"
                >
                  Retry
                </button>
              </p>
            )}
            {list.length === 0 ? (
              <div className="og-paper grid min-h-80 place-content-center justify-items-center gap-2 p-6 text-center lg:min-h-[26rem]">
                <span className="mb-2 grid size-12 place-items-center rounded-full bg-[var(--og-paper-2)] text-[var(--og-violet-2)]">
                  <BellOff className="size-5" aria-hidden />
                </span>
                <p className="font-semibold">
                  {group === "unread" ? "Nothing unread" : "Nothing here yet"}
                </p>
                <p className="max-w-sm text-sm text-[var(--og-muted)]">
                  Registrations, reminders, event changes and club news show up
                  here.
                </p>
                <Link href="/events" className="og-btn mt-3">
                  Explore events
                </Link>
              </div>
            ) : (
              <ul className="og-paper divide-y divide-[var(--og-paper-line)] px-5 py-1.5 max-md:px-4">
                {list.slice(0, shown).map((n) => (
                  <Row key={`${n.from}-${n.id}`} n={n} onMark={mark} />
                ))}
              </ul>
            )}
            {list.length > shown && (
              <button
                type="button"
                className="dz-btn dz-btn--ghost self-center"
                onClick={() => setShown(shown + PAGE)}
              >
                Show older
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Row({
  n,
  onMark,
}: {
  n: Item;
  onMark: (items: Item[], read: boolean) => void;
}) {
  const Icon = ICON[n.kind] ?? Megaphone;
  const title = (
    <span className={`text-sm ${n.read ? "font-medium" : "font-semibold"}`}>
      {!n.read && <span className="sr-only">Unread: </span>}
      {n.title}
    </span>
  );
  return (
    <li className="flex items-start gap-3.5 py-3.5 max-md:flex-wrap max-md:gap-x-3 max-md:gap-y-0 max-md:pb-1">
      <span className="relative mt-0.5 grid size-9 shrink-0 place-items-center rounded-full bg-[var(--og-paper-2)] text-[var(--og-violet-2)]">
        <Icon className="size-4" aria-hidden />
        {!n.read && (
          <span
            aria-hidden
            className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-[var(--og-violet)]"
          />
        )}
      </span>
      <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
        {n.href ? (
          <Link
            href={n.href}
            className="hover:underline"
            onClick={() => !n.read && onMark([n], true)}
          >
            {title}
          </Link>
        ) : (
          title
        )}
        {n.body && (
          <p className="mt-0.5 whitespace-pre-line text-ui text-[var(--og-muted)]">
            {n.body}
          </p>
        )}
        <p className="mt-1 text-xs text-[var(--og-muted)]">
          {n.meta && `${n.meta} · `}
          {fmt.format(new Date(n.at))}
        </p>
      </div>
      {(!n.read || n.from === "stored") && (
        <button
          type="button"
          className="shrink-0 py-1 text-xs text-[var(--og-muted)] hover:text-[var(--og-text)] max-md:min-h-11 max-md:basis-full max-md:pl-12 max-md:text-left max-md:text-[13px] max-md:font-medium"
          onClick={() => onMark([n], !n.read)}
        >
          {n.read ? "Mark unread" : "Mark read"}
        </button>
      )}
    </li>
  );
}
