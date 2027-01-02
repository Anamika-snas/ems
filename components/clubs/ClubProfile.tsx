"use client";

import type React from "react";
import { useEffect, useMemo, useState } from "react";
import { useApi } from "@/components/admin/kit";
import { toUserRole } from "@/components/discover/useUserRole";
import { ApplyPanel, FollowButton, type JoinInfo } from "./JoinPanel";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { FitImg } from "@/components/student/FitImg";
import { clubGradient } from "@/lib/clubs/cover";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  Clock,
  Globe,
  Instagram,
  Linkedin,
  Mail,
  MapPin,
  Megaphone,
  Pencil,
  Trophy,
  X,
} from "lucide-react";
import { SafeImg } from "@/components/student/SafeImg";
import {
  clubLogo,
  eventCategory,
  eventCover,
  eventLocation,
  formatEventDate,
  formatEventTime,
  type DiscoverEvent,
} from "@/components/discover/types";
import {
  ACHIEVEMENT_KINDS,
  formatPastDate,
  sortTeam,
  type ClubPageSettings,
  type TeamMember,
} from "@/lib/clubs/page-settings";
import {
  eventStage,
  STAGE_LABEL,
  STAGE_TONE,
  type LifecycleEvent,
} from "@/lib/events/lifecycle";
import { ClubPageView, type ClubInfo } from "@/components/clubs/ClubPageView";
import { ActivityFeed, useClubActivity } from "@/components/clubs/ActivityFeed";
import { categoryLabel } from "@/lib/clubs/activity";
import { useSession } from "next-auth/react";
import { useSessionState } from "@/lib/session-state";

export type ClubEvent = DiscoverEvent & LifecycleEvent;

/** Columns the club page reads for each event. */
export const CLUB_EVENT_FIELDS =
  "id,name,description,start_datetime,end_datetime,event_type,theme,venue,city,banners,status,category,theme_colors,publish_at,registration_opens_at,registration_closes_at,results_status";

type Stats = {
  members: number | null;
  conducted: number;
  ongoing: number;
  upcoming: number;
  participants: number;
};
type Notice = { id: string; title: string; body: string; created_at: string };
type Me = { id: string; role: string } | null;

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "activity", label: "Activity" },
  { id: "events", label: "Events" },
  { id: "team", label: "Core Team" },
  { id: "achievements", label: "Achievements" },
  { id: "gallery", label: "Gallery" },
  { id: "announcements", label: "Announcements" },
  { id: "about", label: "About" },
] as const;
type Tab = (typeof TABS)[number]["id"];

/** Built-in blocks that now have their own tab or header spot. */
const COVERED = new Set([
  "about",
  "gallery",
  "events",
  "upcoming",
  "stats",
  "coordinator",
  "links",
]);

function json<T>(url: string, init?: RequestInit): Promise<T> {
  return fetch(url, { cache: "no-store", ...init }).then(async (r) => {
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(body?.error ?? `HTTP ${r.status}`);
    return body.data as T;
  });
}

function bucket(e: ClubEvent, now: Date) {
  const s = eventStage(e, now);
  if (s === "ongoing") return "ongoing";
  if (s === "completed" || s === "results_published" || s === "archived")
    return "completed";
  return "upcoming";
}

const toneClass: Record<string, string> = {
  ok: "text-emerald-300 border-emerald-400/30",
  warn: "text-amber-300 border-amber-400/30",
  err: "text-red-300 border-red-400/30",
  info: "text-sky-300 border-sky-400/30",
  muted: "text-[var(--dz-muted)] border-[var(--dz-border-strong)]",
};

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

export function ClubProfile({
  club,
  page,
  events,
}: {
  club: ClubInfo;
  page: ClubPageSettings;
  events: ClubEvent[];
}) {
  const pathname = usePathname();
  const [now] = useState(() => new Date());
  const [tab, setTab] = useState<Tab>("overview");
  const [stats, setStats] = useSessionState<Stats | null>(
    `club-stats:${club.id}`,
    null
  );
  const [notices, setNotices] = useSessionState<Notice[] | null>(
    `club-notices:${club.id}`,
    null
  );
  const [me, setMe] = useSessionState<Me>("me", null);
  const activity = useClubActivity(club.id);
  const [photo, setPhoto] = useState<{ url: string; caption: string } | null>(
    null
  );

  // Deep links: /clubs/x#events opens that tab.
  useEffect(() => {
    const h = window.location.hash.slice(1);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (TABS.some((t) => t.id === h)) setTab(h as Tab);
  }, []);
  const go = (t: Tab) => {
    setTab(t);
    history.replaceState(null, "", t === "overview" ? " " : `#${t}`);
  };

  useEffect(() => {
    json<{ stats: Stats }>(`/api/clubs/${club.id}/stats`)
      .then((d) => setStats(d.stats))
      .catch(() => {});
    json<{ announcements: Notice[] }>(`/api/clubs/${club.id}/announcements`)
      .then((d) => setNotices(d.announcements))
      .catch(() => setNotices((n) => n ?? []));
  }, [club.id, setNotices, setStats]);

  const { status: sessionStatus } = useSession();
  useEffect(() => {
    if (sessionStatus === "loading") return;
    // A guest has no account to ask for.
    if (sessionStatus === "unauthenticated") {
      setMe(null);
      return;
    }
    json<{ user: { id: string; role: string } }>("/api/me")
      // users.role stores students as "user".
      .then((d) => setMe({ id: d.user.id, role: toUserRole(d.user.role) }))
      .catch(() => setMe(null));
  }, [sessionStatus, setMe]);

  const grouped = useMemo(() => {
    const g = {
      upcoming: [] as ClubEvent[],
      ongoing: [] as ClubEvent[],
      completed: [] as ClubEvent[],
    };
    for (const e of events) g[bucket(e, now)].push(e);
    g.completed.reverse(); // newest first
    return g;
  }, [events, now]);

  const team = sortTeam(page.team);
  const coordinator =
    club.faculty_coordinator ||
    team.find((m) => m.position === "Faculty Coordinator")?.name ||
    "";
  const president =
    page.president || team.find((m) => m.position === "President")?.name || "";
  const logo = club.avatar_url || clubLogo(club.name);
  const cover =
    page.cover_url ||
    page.gallery[0]?.url ||
    (events[0] ? eventCover(events[0], 0, "21:9") : "");
  const links = [
    page.links.website && {
      href: page.links.website,
      label: "Website",
      icon: Globe,
    },
    page.links.instagram && {
      href: page.links.instagram,
      label: "Instagram",
      icon: Instagram,
    },
    page.links.linkedin && {
      href: page.links.linkedin,
      label: "LinkedIn",
      icon: Linkedin,
    },
    page.links.email && {
      href: `mailto:${page.links.email}`,
      label: "Email",
      icon: Mail,
    },
  ].filter(Boolean) as { href: string; label: string; icon: typeof Globe }[];

  const canEdit = me?.role === "club" && me.id === club.id;
  const isAdmin = me?.role === "admin";
  const posted = [
    ...(activity.feed?.pinned ?? []),
    ...(activity.feed?.rest ?? []),
  ];
  const photos = [
    ...page.gallery,
    ...posted.filter((a) => !a.auto).flatMap((a) => a.media),
    ...page.past_events
      .filter((p) => p.image)
      .map((p) => ({ url: p.image, caption: p.title })),
    ...page.achievements
      .filter((a) => a.image)
      .map((a) => ({ url: a.image, caption: a.title })),
  ];
  const hasCustom = page.blocks.some((b) => b.visible && !COVERED.has(b.type));

  const STAT_ITEMS: [string, number | null | undefined][] = [
    ["Members", stats?.members],
    ["Events conducted", stats?.conducted],
    ["Upcoming", stats ? stats.upcoming + stats.ongoing : undefined],
    ["Participants", stats?.participants],
  ];

  return (
    <div
      className="flex flex-col gap-6 [overflow-wrap:anywhere]"
      style={{ ["--club-accent" as string]: page.accent }}
    >
      <Link
        href="/clubs"
        className="flex w-fit items-center gap-1.5 text-xs text-[var(--dz-muted)] hover:text-[var(--dz-text)] max-md:-my-3 max-md:min-h-11 max-md:text-[13px]"
      >
        <ArrowLeft className="size-3" aria-hidden />
        All clubs
      </Link>

      {/* ── Header ─────────────────────────────────────────────── */}
      <header className="dz-panel overflow-hidden !p-0">
        <div
          className={`relative overflow-hidden bg-[var(--dz-surface-2)] ${cover ? "dz-media aspect-[21/9]" : "h-36 sm:h-48"}`}
        >
          {cover ? (
            <FitImg key={cover} src={cover} loading="eager" />
          ) : (
            <div
              aria-hidden
              className="size-full"
              style={{ background: clubGradient(club.name, page.accent) }}
            />
          )}
          <div
            aria-hidden
            className="absolute inset-x-0 bottom-0 h-1"
            style={{ background: page.accent }}
          />
        </div>
        <div className="flex flex-col gap-5 p-5 max-md:gap-4 max-sm:p-4 sm:p-6 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 gap-4 max-sm:flex-col max-sm:gap-3">
            <span className="relative z-10 -mt-14 grid size-20 shrink-0 place-items-center overflow-hidden rounded-2xl border-4 max-sm:-mt-12 border-[var(--dz-surface-1)] bg-[var(--dz-surface-3)] text-xl font-semibold text-[var(--dz-muted)] sm:-mt-16 sm:size-24">
              <SafeImg
                src={logo}
                alt=""
                className="size-full bg-white object-contain"
                fallback={initials(club.name)}
              />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--dz-muted)]">
                <span className="dz-chip">{page.category || "Club"}</span>
                {page.established && <span>Since {page.established}</span>}
              </div>
              <h1 className="mt-2 text-2xl font-semibold tracking-[-0.02em] sm:text-[28px]">
                {club.name}
              </h1>
              {(page.tagline || club.about) && (
                <p className="mt-1.5 line-clamp-2 max-w-2xl text-sm leading-relaxed text-[var(--dz-muted)]">
                  {page.tagline || club.about}
                </p>
              )}
              <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-2 text-sm">
                {coordinator && (
                  <div>
                    <dt className="text-xs text-[var(--dz-faint)]">
                      Faculty coordinator
                    </dt>
                    <dd className="font-medium">{coordinator}</dd>
                  </div>
                )}
                {president && (
                  <div>
                    <dt className="text-xs text-[var(--dz-faint)]">
                      President
                    </dt>
                    <dd className="font-medium">{president}</dd>
                  </div>
                )}
              </dl>
            </div>
          </div>

          <div className="flex shrink-0 flex-col gap-3 lg:items-end">
            <div className="flex flex-wrap gap-2">
              {me?.role === "student" && <FollowButton clubId={club.id} />}
              <JoinButton
                clubId={club.id}
                me={me}
                back={pathname ?? "/clubs"}
              />
              {canEdit && (
                <Link href="/club/club-page" className="dz-btn dz-btn--ghost">
                  <Pencil className="size-4" aria-hidden />
                  Edit club
                </Link>
              )}
              {isAdmin && (
                <Link href="/admin?tab=clubs" className="dz-btn dz-btn--ghost">
                  <Pencil className="size-4" aria-hidden />
                  Manage club
                </Link>
              )}
            </div>
            {links.length > 0 && (
              <ul className="flex gap-1" aria-label="Links">
                {links.map(({ href, label, icon: Icon }) => (
                  <li key={label}>
                    <a
                      href={href}
                      target={href.startsWith("mailto:") ? undefined : "_blank"}
                      rel="noopener noreferrer"
                      aria-label={label}
                      title={label}
                      className="dz-icon-btn"
                    >
                      <Icon className="size-4" aria-hidden />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Stats: counted from records by /api/clubs/<id>/stats. */}
        <dl className="grid grid-cols-2 border-t border-[var(--dz-border)] sm:grid-cols-4">
          {STAT_ITEMS.map(([label, n], i) => (
            <div
              key={label}
              className={`px-5 py-4 max-sm:px-4 max-sm:py-3 sm:px-6 ${i % 2 ? "border-l" : ""} ${i > 1 ? "border-t sm:border-t-0" : ""} ${i === 2 ? "sm:border-l" : ""} border-[var(--dz-border)]`}
            >
              <dt className="text-xs text-[var(--dz-muted)]">{label}</dt>
              <dd className="mt-1 text-xl font-semibold tabular-nums">
                {n === undefined ? (
                  <span className="inline-block h-6 w-8 animate-pulse rounded bg-[var(--dz-surface-3)]" />
                ) : n === null ? (
                  "—"
                ) : (
                  n
                )}
              </dd>
            </div>
          ))}
        </dl>
      </header>

      {/* ── Tabs ───────────────────────────────────────────────── */}
      <nav
        role="tablist"
        aria-label="Club sections"
        className="dz-scroll -mb-px flex gap-1 overflow-x-auto border-b border-[var(--dz-border)]"
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`panel-${t.id}`}
            onClick={() => go(t.id)}
            className={`relative shrink-0 px-3 py-2.5 text-sm transition-colors max-md:min-h-11 ${
              tab === t.id
                ? "font-medium text-[var(--dz-text)] after:absolute after:inset-x-3 after:-bottom-px after:h-0.5 after:bg-[var(--dz-text)]"
                : "text-[var(--dz-muted)] hover:text-[var(--dz-text)]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </nav>

      <div
        role="tabpanel"
        id={`panel-${tab}`}
        aria-labelledby={`tab-${tab}`}
        className="min-h-[240px]"
      >
        {tab === "overview" && (
          <div className="grid grid-cols-1 gap-8 max-md:gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="flex min-w-0 flex-col gap-8 max-md:gap-6">
              <Block title="Introduction">
                {club.about ? (
                  <p className="whitespace-pre-line text-sm leading-relaxed text-[var(--dz-muted)]">
                    {club.about}
                  </p>
                ) : (
                  <Empty>
                    This club hasn&apos;t written an introduction yet.
                  </Empty>
                )}
              </Block>
              {page.objectives.length > 0 && (
                <Block title="Objectives">
                  <ol className="flex flex-col gap-2 text-sm">
                    {page.objectives.map((o, i) => (
                      <li key={o} className="flex gap-3">
                        <span className="font-mono text-xs leading-5 text-[var(--dz-faint)]">
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        <span className="leading-relaxed">{o}</span>
                      </li>
                    ))}
                  </ol>
                </Block>
              )}
              <Block
                title="Upcoming events"
                action={
                  grouped.upcoming.length > 3 ? (
                    <TabLink onClick={() => go("events")}>See all</TabLink>
                  ) : null
                }
              >
                {[...grouped.ongoing, ...grouped.upcoming].length ? (
                  <EventGrid
                    events={[...grouped.ongoing, ...grouped.upcoming].slice(
                      0,
                      3
                    )}
                    now={now}
                  />
                ) : (
                  <Empty>No upcoming events right now.</Empty>
                )}
              </Block>
              <Block title="Recent activity">
                {grouped.completed.length ? (
                  <ul className="divide-y divide-[var(--dz-border)] rounded-xl border border-[var(--dz-border)]">
                    {grouped.completed.slice(0, 4).map((e) => (
                      <li key={e.id}>
                        <Link
                          href={`/events/${e.id}`}
                          className="flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-white/[0.02]"
                        >
                          <span className="truncate font-medium">{e.name}</span>
                          <span className="shrink-0 text-xs text-[var(--dz-muted)]">
                            {formatEventDate(e.start_datetime)}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Empty>No past events on EMS yet.</Empty>
                )}
              </Block>
              {hasCustom && (
                <ClubPageView
                  club={club}
                  page={page}
                  events={events}
                  now={now.getTime()}
                  bare
                  only={(b) => !COVERED.has(b.type)}
                />
              )}
            </div>
            <aside className="flex flex-col gap-8 max-md:gap-6">
              <Block
                title="Latest activity"
                action={
                  posted.length > 3 ? (
                    <TabLink onClick={() => go("activity")}>See all</TabLink>
                  ) : null
                }
              >
                {!activity.feed && !activity.failed ? (
                  <div className="h-20 animate-pulse rounded-xl bg-[var(--dz-surface-2)]" />
                ) : posted.length ? (
                  <ul className="flex flex-col divide-y divide-[var(--dz-border)]">
                    {[...posted]
                      .sort((a, b) => b.publish_at.localeCompare(a.publish_at))
                      .slice(0, 3)
                      .map((a) => (
                        <li key={a.id} className="py-2.5 first:pt-0">
                          <button
                            type="button"
                            onClick={() => go("activity")}
                            className="text-left"
                          >
                            <span className="block text-xs text-[var(--dz-muted)]">
                              {categoryLabel(a.category)} ·{" "}
                              {new Date(a.publish_at).toLocaleDateString(
                                "en-IN",
                                {
                                  day: "numeric",
                                  month: "short",
                                }
                              )}
                            </span>
                            <span className="mt-0.5 block text-sm font-medium leading-snug hover:underline">
                              {a.title}
                            </span>
                          </button>
                        </li>
                      ))}
                  </ul>
                ) : (
                  <Empty>No activity yet.</Empty>
                )}
              </Block>
              <Block
                title="Latest announcements"
                action={
                  notices && notices.length > 2 ? (
                    <TabLink onClick={() => go("announcements")}>
                      See all
                    </TabLink>
                  ) : null
                }
              >
                <NoticeList notices={notices?.slice(0, 2) ?? null} />
              </Block>
              <Block
                title="Recent achievements"
                action={
                  page.achievements.length > 3 ? (
                    <TabLink onClick={() => go("achievements")}>
                      See all
                    </TabLink>
                  ) : null
                }
              >
                {page.achievements.length ? (
                  <ul className="flex flex-col gap-3">
                    {page.achievements.slice(0, 3).map((a) => (
                      <li key={a.title} className="flex gap-3 text-sm">
                        <Trophy
                          className="mt-0.5 size-4 shrink-0 text-[var(--club-accent)]"
                          aria-hidden
                        />
                        <span>
                          <span className="font-medium">{a.title}</span>
                          {a.date && (
                            <span className="block text-xs text-[var(--dz-muted)]">
                              {formatPastDate(a.date)}
                            </span>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Empty>No achievements added yet.</Empty>
                )}
              </Block>
            </aside>
          </div>
        )}

        {tab === "events" && (
          <div className="flex flex-col gap-10 max-md:gap-6">
            {(
              [
                ["ongoing", "Happening now"],
                ["upcoming", "Upcoming"],
                ["completed", "Completed"],
              ] as const
            ).map(([k, title]) => (
              <Block key={k} title={title} count={grouped[k].length}>
                {grouped[k].length ? (
                  <EventGrid events={grouped[k]} now={now} />
                ) : (
                  <Empty>
                    {k === "ongoing"
                      ? "Nothing is running right now."
                      : k === "upcoming"
                        ? "No upcoming events."
                        : "No completed events yet."}
                  </Empty>
                )}
              </Block>
            ))}
          </div>
        )}

        {tab === "team" &&
          (team.length ? (
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-4">
              {team.map((m, i) => (
                <TeamCard key={`${m.name}-${i}`} m={m} />
              ))}
            </ul>
          ) : (
            <Empty>The club hasn&apos;t listed its core team yet.</Empty>
          ))}

        {tab === "achievements" &&
          (page.achievements.length ? (
            <ul className="grid gap-4 md:grid-cols-2">
              {page.achievements.map((a, i) => (
                <li
                  key={`${a.title}-${i}`}
                  className="dz-panel flex overflow-hidden !p-0"
                >
                  {a.image && (
                    <button
                      type="button"
                      onClick={() =>
                        setPhoto({ url: a.image, caption: a.title })
                      }
                      className="w-32 shrink-0 sm:w-40"
                      aria-label={`Open photo: ${a.title}`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={a.image}
                        alt=""
                        className="size-full object-cover"
                      />
                    </button>
                  )}
                  <div className="min-w-0 p-4">
                    <p className="text-xs font-medium text-[var(--club-accent)]">
                      {ACHIEVEMENT_KINDS.find((k) => k.value === a.kind)?.label}
                      {a.date && (
                        <span className="text-[var(--dz-muted)]">
                          {" "}
                          · {formatPastDate(a.date)}
                        </span>
                      )}
                    </p>
                    <h3 className="mt-1 font-semibold leading-snug">
                      {a.title}
                    </h3>
                    {a.description && (
                      <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-[var(--dz-muted)]">
                        {a.description}
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No achievements added yet.</Empty>
          ))}

        {tab === "gallery" &&
          (photos.length ? (
            <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
              {photos.map((p, i) => (
                <li key={`${p.url}-${i}`}>
                  <button
                    type="button"
                    onClick={() => setPhoto(p)}
                    className="group block w-full overflow-hidden rounded-xl border border-[var(--dz-border)] text-left"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={p.url}
                      alt={p.caption || `${club.name} photo ${i + 1}`}
                      loading="lazy"
                      className="aspect-[4/3] w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No photos yet.</Empty>
          ))}

        {tab === "activity" && (
          <div className="max-w-3xl">
            <ActivityFeed
              feed={activity.feed}
              failed={activity.failed}
              onPhoto={setPhoto}
            />
          </div>
        )}

        {tab === "announcements" && <NoticeList notices={notices} />}

        {tab === "about" && (
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
            <Block title={`About ${club.name}`}>
              {club.about ? (
                <p className="whitespace-pre-line text-sm leading-relaxed text-[var(--dz-muted)]">
                  {club.about}
                </p>
              ) : (
                <Empty>No description yet.</Empty>
              )}
              {page.highlights.length > 0 && (
                <ul className="mt-5 flex flex-wrap gap-2">
                  {page.highlights.map((h) => (
                    <li key={h} className="dz-chip !h-7">
                      {h}
                    </li>
                  ))}
                </ul>
              )}
            </Block>
            <dl className="dz-panel flex flex-col gap-4 p-5 text-sm">
              {(
                [
                  ["Category", page.category],
                  ["Established", page.established],
                  [
                    "Faculty coordinator",
                    [coordinator, club.faculty_coordinator_designation]
                      .filter(Boolean)
                      .join(", "),
                  ],
                  ["President", president],
                  ["Email", page.links.email],
                ] as const
              )
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-xs text-[var(--dz-faint)]">{k}</dt>
                    <dd className="mt-0.5 break-words font-medium">{v}</dd>
                  </div>
                ))}
            </dl>
          </div>
        )}
      </div>

      {photo && <Lightbox photo={photo} onClose={() => setPhoto(null)} />}
    </div>
  );
}

/* ── Pieces ──────────────────────────────────────────────────────────── */

function Block({
  title,
  count,
  action,
  children,
}: {
  title: string;
  count?: number;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="text-base font-semibold">
          {title}
          {count !== undefined && (
            <span className="ml-2 text-sm font-normal text-[var(--dz-muted)]">
              {count}
            </span>
          )}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function TabLink({
  onClick,
  children,
}: {
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-xs text-[var(--dz-muted)] hover:text-[var(--dz-text)] max-md:-my-3 max-md:min-h-11 max-md:text-[13px]"
    >
      {children} →
    </button>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-xl border border-dashed border-[var(--dz-border-strong)] px-4 py-6 text-center text-sm text-[var(--dz-muted)]">
      {children}
    </p>
  );
}

function EventGrid({ events, now }: { events: ClubEvent[]; now: Date }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {events.map((e, i) => {
        const stage = eventStage(e, now);
        const time = formatEventTime(e.start_datetime);
        return (
          <li key={e.id} className="dz-card flex flex-col overflow-hidden">
            <div className="dz-media aspect-[16/9]">
              <FitImg src={eventCover(e, i)} />
              <span
                className={`dz-chip dz-dark-chip absolute left-3 top-3 z-10 ${toneClass[STAGE_TONE[stage]]}`}
              >
                {STAGE_LABEL[stage]}
              </span>
            </div>
            <div className="flex flex-1 flex-col p-4">
              <p className="text-xs font-medium text-[var(--dz-muted)]">
                {eventCategory(e)}
              </p>
              <h3 className="mt-1 line-clamp-2 font-semibold leading-snug">
                {e.name}
              </h3>
              <ul className="mt-3 flex flex-col gap-1.5 text-xs text-[var(--dz-muted)]">
                <li className="flex items-center gap-1.5">
                  <CalendarDays className="size-3.5 shrink-0" aria-hidden />
                  {formatEventDate(e.start_datetime)}
                  {time && (
                    <>
                      <Clock className="ml-2 size-3.5 shrink-0" aria-hidden />
                      {time}
                    </>
                  )}
                </li>
                <li className="flex items-center gap-1.5">
                  <MapPin className="size-3.5 shrink-0" aria-hidden />
                  <span className="truncate">
                    {eventLocation(e) || "Venue TBA"}
                  </span>
                </li>
              </ul>
              <Link
                href={`/events/${e.id}`}
                className="dz-btn dz-btn--ghost mt-4 h-9 w-full"
              >
                View details
              </Link>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function TeamCard({ m }: { m: TeamMember }) {
  return (
    <li className="dz-panel flex flex-col items-center p-5 text-center">
      <span className="grid size-20 place-items-center overflow-hidden rounded-full bg-[var(--dz-surface-3)] text-lg font-semibold text-[var(--dz-muted)]">
        <SafeImg
          src={m.photo}
          alt=""
          className="size-full object-cover"
          fallback={initials(m.name)}
        />
      </span>
      <p className="mt-3 font-semibold leading-snug">{m.name}</p>
      <p className="mt-0.5 text-sm text-[var(--club-accent)]">{m.position}</p>
      {(m.department || m.year) && (
        <p className="mt-1 text-xs text-[var(--dz-muted)]">
          {[m.department, m.year].filter(Boolean).join(" · ")}
        </p>
      )}
    </li>
  );
}

function NoticeList({ notices }: { notices: Notice[] | null }) {
  if (notices === null)
    return (
      <div className="h-20 animate-pulse rounded-xl bg-[var(--dz-surface-2)]" />
    );
  if (!notices.length) return <Empty>No announcements yet.</Empty>;
  return (
    <ul className="flex flex-col gap-3">
      {notices.map((n) => (
        <li key={n.id} className="dz-panel p-4">
          <p className="flex items-center gap-2 text-xs text-[var(--dz-muted)]">
            <Megaphone className="size-3.5" aria-hidden />
            {new Date(n.created_at).toLocaleDateString("en-IN", {
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
          </p>
          <h3 className="mt-1.5 font-semibold leading-snug">{n.title}</h3>
          <p className="mt-1 line-clamp-6 whitespace-pre-line text-sm leading-relaxed text-[var(--dz-muted)]">
            {n.body}
          </p>
        </li>
      ))}
    </ul>
  );
}

/**
 * Applying to the club, or Member (leave). Hidden for staff accounts and
 * before setup.
 */
function JoinButton({
  clubId,
  me,
  back,
}: {
  clubId: string;
  me: Me;
  back: string;
}) {
  const [state, setState] = useState<{
    member: boolean;
    available: boolean;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const join = useApi<JoinInfo>(`/api/clubs/${clubId}/apply`);

  useEffect(() => {
    json<{ member: boolean; available: boolean }>(
      `/api/clubs/${clubId}/membership`
    )
      .then(setState)
      .catch(() => setState(null));
  }, [clubId, me?.id]);

  if (!state?.available || !join.data) return null;
  if (me && me.role !== "student") return null;
  if (!me)
    return join.data.open ? (
      <Link
        href={`/login?callbackUrl=${encodeURIComponent(back)}`}
        className="dz-btn dz-btn--primary"
      >
        Apply to join
      </Link>
    ) : null;
  if (!state.member)
    return (
      <ApplyPanel clubId={clubId} info={join.data} onChanged={join.reload} />
    );

  const leave = async () => {
    if (!confirm("Leave this club? To come back you'll have to apply again."))
      return;
    setBusy(true);
    setErr(null);
    try {
      await json(`/api/clubs/${clubId}/membership`, { method: "DELETE" });
      setState({ ...state, member: false });
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Try again");
    } finally {
      setBusy(false);
    }
  };

  return (
    <span className="flex flex-col items-start gap-1">
      <span className="dz-chip">
        <Check className="size-4" aria-hidden /> Member
      </span>
      <button
        type="button"
        onClick={leave}
        disabled={busy}
        className="text-xs text-[var(--dz-muted)] underline max-md:min-h-11 max-md:text-sm"
      >
        {busy ? "Leaving…" : "Leave club"}
      </button>
      {err && <span className="text-xs text-red-300">{err}</span>}
    </span>
  );
}

function Lightbox({
  photo,
  onClose,
}: {
  photo: { url: string; caption: string };
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={photo.caption || "Photo"}
      className="fixed inset-0 z-[80] grid place-items-center bg-black/85 p-4"
      onClick={onClose}
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        autoFocus
        className="absolute right-4 top-4 grid size-10 max-md:size-11 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"
      >
        <X className="size-5" aria-hidden />
      </button>
      <figure onClick={(e) => e.stopPropagation()} className="max-w-5xl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={photo.url}
          alt={photo.caption}
          className="max-h-[80dvh] w-auto rounded-xl object-contain"
        />
        {photo.caption && (
          <figcaption className="mt-3 text-center text-sm text-white/80">
            {photo.caption}
          </figcaption>
        )}
      </figure>
    </div>
  );
}
