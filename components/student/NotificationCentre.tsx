"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Award,
  BellOff,
  CalendarClock,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Lightbulb,
  Megaphone,
  RefreshCw,
  Star,
  Ticket,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import type { NotificationKind } from "@/lib/notifications";
import { send, useApi } from "@/components/admin/kit";
import { EmptyState, ErrorState } from "@/components/discover/LoadStates";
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
  ["all", "All"],
  ["unread", "Unread"],
  ["events", "Events"],
  ["clubs", "Clubs and notices"],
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
  const list = items.filter((i) =>
    group === "unread"
      ? !i.read
      : group === "events"
        ? !CLUB_KINDS.has(i.kind)
        : group === "clubs"
          ? CLUB_KINDS.has(i.kind)
          : true
  );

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
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold leading-tight tracking-[-0.02em] sm:text-[28px]">
            Notifications
          </h1>
          <p className="mt-1.5 text-sm text-zinc-400" role="status">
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
        <>
          <div
            role="group"
            aria-label="Show"
            className="og-seg self-start overflow-x-auto"
          >
            {GROUPS.map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={group === id}
                onClick={() => {
                  setGroup(id);
                  setShown(PAGE);
                }}
              >
                {label}
              </button>
            ))}
          </div>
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
            <EmptyState
              icon={<BellOff className="size-5" aria-hidden />}
              title={group === "unread" ? "Nothing unread" : "Nothing here yet"}
              message="Registrations, reminders, event changes and club news show up here."
              action={
                <Link href="/events" className="dz-btn dz-btn--ghost">
                  Explore events
                </Link>
              }
            />
          ) : (
            <ul className="divide-y divide-[var(--og-line)]">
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
        </>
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
    <li className="flex items-start gap-3.5 py-3.5">
      <span className="relative mt-0.5 grid size-9 shrink-0 place-items-center rounded-full bg-white/[0.06] text-zinc-300">
        <Icon className="size-4" aria-hidden />
        {!n.read && (
          <span
            aria-hidden
            className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-[var(--og-violet)]"
          />
        )}
      </span>
      <div className="min-w-0 flex-1">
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
          <p className="mt-0.5 whitespace-pre-line text-ui text-zinc-400">
            {n.body}
          </p>
        )}
        <p className="mt-1 text-xs text-faint">
          {n.meta && `${n.meta} · `}
          {fmt.format(new Date(n.at))}
        </p>
      </div>
      {(!n.read || n.from === "stored") && (
        <button
          type="button"
          className="shrink-0 py-1 text-xs text-zinc-400 hover:text-white"
          onClick={() => onMark([n], !n.read)}
        >
          {n.read ? "Mark unread" : "Mark read"}
        </button>
      )}
    </li>
  );
}
