"use client";

import type React from "react";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CalendarDays,
  CalendarPlus,
  Globe,
  Instagram,
  Linkedin,
  Eye,
  EyeOff,
  GripVertical,
  Mail,
  MapPin,
  Pencil,
  Trash2,
  X,
} from "lucide-react";
import { HeroBanner } from "@/components/discover/HeroBanner";
import { EventCard } from "@/components/discover/EventCard";
import {
  clubLogo,
  eventCategory,
  eventCover,
  eventLocation,
  formatEventDate,
  type DiscoverEvent,
} from "@/components/discover/types";
import {
  BLOCKS,
  formatPastDate,
  safeUrl,
  normalizeLink,
  youtubeId,
  type Area,
  type Block,
  type ClubPageSettings,
} from "@/lib/clubs/page-settings";

export type ClubInfo = {
  id: string;
  name: string;
  about: string | null;
  avatar_url: string | null;
  faculty_coordinator?: string | null;
  faculty_coordinator_designation?: string | null;
};

/** Preview-only controls: drag blocks around and act on them in place. */
export type PreviewEdit = {
  onMove: (id: string, area: Area, beforeId: string | null) => void;
  onToggle: (id: string) => void;
  onSwap: (id: string) => void;
  onRemove: (id: string) => void;
  onEdit: (id: string) => void;
};

type DropTarget = { area: Area; beforeId: string | null } | null;

/**
 * A club's public page, built from the blocks the club placed in the main
 * column and the sidebar. Used by /clubs/<name> and by the live preview in
 * the club's page editor; with `edit`, blocks can be dragged between and
 * within the two columns, and hidden or empty blocks show as placeholders.
 */
export function ClubPageView({
  club,
  page,
  events,
  now,
  edit,
  bare,
  only,
}: {
  club: ClubInfo;
  page: ClubPageSettings;
  events: DiscoverEvent[];
  now: number;
  edit?: PreviewEdit;
  /** Just the blocks, in one column: no hero, no identity card. */
  bare?: boolean;
  /** With `bare`: which blocks to show. */
  only?: (b: Block) => boolean;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [target, setTarget] = useState<DropTarget>(null);

  const logo = club.avatar_url || clubLogo(club.name);
  const upcoming = events.filter(
    (e) => e.start_datetime && new Date(e.start_datetime).getTime() >= now
  );
  const banner = events.find((e) => e.banners && Object.keys(e.banners).length);
  const cover =
    page.cover_url ||
    page.gallery[0]?.url ||
    (banner ? eventCover(banner, 0, "21:9") : undefined);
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

  /** One block's content, or null when it has nothing to show. */
  const render = (b: Block, area: Area): React.ReactNode => {
    const side = area === "side";
    switch (b.type) {
      case "about":
        return club.about ? (
          <Section title="About" side={side}>
            <p className="dz-panel whitespace-pre-line p-5 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
              {club.about}
            </p>
          </Section>
        ) : null;
      case "highlights":
        return page.highlights.length ? (
          <Section title="Highlights" side={side}>
            <ul className="flex flex-wrap gap-2">
              {page.highlights.map((h) => (
                <li
                  key={h}
                  className="rounded-full border px-3 py-1.5 text-sm"
                  style={{
                    borderColor: `${page.accent}66`,
                    background: `${page.accent}1f`,
                  }}
                >
                  {h}
                </li>
              ))}
            </ul>
          </Section>
        ) : null;
      case "gallery":
        return page.gallery.length ? (
          <Section title="Gallery" count={page.gallery.length} side={side}>
            <ul
              className={`grid gap-3 ${side ? "grid-cols-2" : "grid-cols-2 @xl:grid-cols-3"}`}
            >
              {page.gallery.map((p, i) => (
                <li key={p.url}>
                  <button
                    type="button"
                    onClick={() => setOpen(i)}
                    className="group block w-full overflow-hidden rounded-xl border border-[var(--dz-border)] text-left"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={p.url}
                      alt={p.caption || `${club.name} photo ${i + 1}`}
                      className="aspect-[4/3] w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    {p.caption && !side && (
                      <p className="truncate px-3 py-2 text-xs text-zinc-600 dark:text-zinc-400">
                        {p.caption}
                      </p>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </Section>
        ) : null;
      case "events":
      case "upcoming": {
        const list = b.type === "events" ? events : upcoming;
        const title = b.type === "events" ? "Events" : "Coming up";
        if (b.type === "upcoming" && list.length === 0) return null;
        if (side)
          return (
            <section className="dz-panel p-5">
              <h2 className="text-lg font-semibold">{title}</h2>
              {list.length === 0 ? (
                <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">
                  No events yet.
                </p>
              ) : (
                <ul className="mt-3 flex flex-col gap-3">
                  {list.slice(0, 6).map((e) => (
                    <li key={e.id}>
                      <Link href={`/events/${e.id}`} className="block">
                        <p className="truncate text-xs font-medium">{e.name}</p>
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-zinc-600 dark:text-zinc-400">
                          <MapPin className="size-2.5" aria-hidden />
                          {eventLocation(e) || "Venue TBA"}
                        </p>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        return (
          <Section title={title} count={list.length}>
            {list.length === 0 ? (
              <p className="dz-panel p-6 text-ui text-zinc-600 dark:text-zinc-400">
                No events posted yet. Check back soon.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-4 @md:grid-cols-2 @4xl:grid-cols-3">
                {list.map((e, i) => (
                  <EventCard
                    key={e.id}
                    href={`/events/${e.id}`}
                    title={e.name}
                    meta={formatEventDate(e.start_datetime)}
                    category={eventCategory(e)}
                    image={eventCover(e, i)}
                    themeColors={e.theme_colors}
                  />
                ))}
              </div>
            )}
          </Section>
        );
      }
      case "stats":
        return (
          <div className="grid grid-cols-2 gap-2">
            {[
              [events.length, "Events"],
              [upcoming.length, "Upcoming"],
            ].map(([n, label]) => (
              <div
                key={label}
                className="dz-panel py-3 text-center"
                style={{ borderColor: `${page.accent}40` }}
              >
                <p className="text-2xl font-semibold">{n}</p>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  {label}
                </p>
              </div>
            ))}
          </div>
        );
      case "past":
        return page.past_events.length ? (
          <Section
            title="Past events"
            count={page.past_events.length}
            side={side}
          >
            <ul
              className={`grid gap-4 ${side ? "grid-cols-1" : "grid-cols-1 @md:grid-cols-2 @4xl:grid-cols-3"}`}
            >
              {page.past_events.map((p, i) => {
                const link = normalizeLink(p.link);
                const img = safeUrl(p.image);
                const when = formatPastDate(p.date);
                return (
                  <li
                    key={`${p.title}-${i}`}
                    className="dz-panel flex flex-col overflow-hidden !p-0"
                  >
                    {img && !side && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={img}
                        alt=""
                        className="aspect-[16/9] w-full object-cover"
                      />
                    )}
                    <div className="flex flex-1 flex-col p-4">
                      {when && (
                        <p
                          className="text-xs font-medium"
                          style={{ color: page.accent }}
                        >
                          {when}
                        </p>
                      )}
                      <p className="mt-1 font-semibold leading-snug">
                        {p.title}
                      </p>
                      {p.description && (
                        <p className="mt-1.5 line-clamp-4 whitespace-pre-line text-sm text-zinc-600 dark:text-zinc-400">
                          {p.description}
                        </p>
                      )}
                      {link && (
                        <a
                          href={link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-3 flex items-center gap-1 text-sm text-zinc-800 dark:text-zinc-200 hover:text-black dark:hover:text-white"
                        >
                          See more
                          <ArrowUpRight className="size-3.5" aria-hidden />
                        </a>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </Section>
        ) : null;
      case "coordinator":
        return club.faculty_coordinator ? (
          <Section title="Faculty coordinator" side={side}>
            <div className="dz-panel p-5">
              <p className="text-lg font-semibold">
                {club.faculty_coordinator}
              </p>
              {club.faculty_coordinator_designation && (
                <p className="text-sm text-zinc-600 dark:text-zinc-400">
                  {club.faculty_coordinator_designation}
                </p>
              )}
            </div>
          </Section>
        ) : null;
      case "links":
        return links.length ? (
          <Section title="Find us" side={side}>
            <ul className="flex flex-wrap gap-2">
              {links.map(({ href, label, icon: Icon }) => (
                <li key={label}>
                  <a
                    href={href}
                    target={href.startsWith("mailto:") ? undefined : "_blank"}
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 rounded-full bg-black/[0.06] dark:bg-white/[0.06] px-3 py-2 text-sm text-zinc-800 dark:text-zinc-200 transition-colors hover:text-black dark:hover:text-white"
                  >
                    <Icon className="size-4" aria-hidden />
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </Section>
        ) : null;
      case "text":
        return b.data.title || b.data.body ? (
          <Section title={b.data.title} side={side}>
            {b.data.body && (
              <p className="dz-panel whitespace-pre-line p-5 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
                {b.data.body}
              </p>
            )}
          </Section>
        ) : null;
      case "image": {
        const url = safeUrl(b.data.url);
        return url ? (
          <figure>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={url}
              alt={b.data.caption || ""}
              className="w-full rounded-2xl border border-[var(--dz-border)] object-cover"
            />
            {b.data.caption && (
              <figcaption className="mt-2 text-center text-xs text-zinc-600 dark:text-zinc-400">
                {b.data.caption}
              </figcaption>
            )}
          </figure>
        ) : null;
      }
      case "button": {
        const href = normalizeLink(b.data.href);
        return href && b.data.label ? (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold text-white transition-opacity hover:opacity-90"
            style={{ background: page.accent }}
          >
            {b.data.label}
            <ArrowUpRight className="size-4" aria-hidden />
          </a>
        ) : null;
      }
      case "quote":
        return b.data.text ? (
          <blockquote
            className="dz-panel border-l-4 p-5"
            style={{ borderLeftColor: page.accent }}
          >
            <p className="whitespace-pre-line text-base italic leading-relaxed text-zinc-800 dark:text-zinc-200">
              “{b.data.text}”
            </p>
            {b.data.by && (
              <footer className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                — {b.data.by}
              </footer>
            )}
          </blockquote>
        ) : null;
      case "video": {
        const id = youtubeId(normalizeLink(b.data.url));
        return id ? (
          <Section title={b.data.title} side={side}>
            <div className="aspect-video overflow-hidden rounded-2xl border border-[var(--dz-border)]">
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${id}`}
                title={b.data.title || `${club.name} video`}
                allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                loading="lazy"
                className="size-full"
              />
            </div>
          </Section>
        ) : null;
      }
    }
  };

  if (bare)
    return (
      <div className="@container flex flex-col gap-8">
        {page.blocks
          .filter((b) => b.visible && (!only || only(b)))
          .map((b) => {
            const node = render(b, "main");
            return node ? <div key={b.id}>{node}</div> : null;
          })}
      </div>
    );

  const area = (a: Area) => {
    if (!edit)
      return page.blocks
        .filter((b) => b.area === a && b.visible)
        .map((b) => {
          const node = render(b, a);
          return node ? <div key={b.id}>{node}</div> : null;
        });

    const list = page.blocks.filter((b) => b.area === a);
    const drop = (e: React.DragEvent) => {
      e.preventDefault();
      if (dragId && target) edit.onMove(dragId, target.area, target.beforeId);
      setDragId(null);
      setTarget(null);
    };
    const line = (
      <div
        aria-hidden
        className="h-1 rounded-full"
        style={{ background: page.accent }}
      />
    );
    return (
      <>
        {list.map((b, i) => (
          <div key={b.id} className="flex flex-col gap-2">
            {dragId &&
              dragId !== b.id &&
              target?.area === a &&
              target.beforeId === b.id &&
              line}
            <EditableBlock
              block={b}
              area={a}
              dragging={dragId === b.id}
              edit={edit}
              onDragStart={() => setDragId(b.id)}
              onDragEnd={() => {
                setDragId(null);
                setTarget(null);
              }}
              onDragOver={(e) => {
                if (!dragId) return;
                e.preventDefault();
                const r = e.currentTarget.getBoundingClientRect();
                const before = e.clientY < r.top + r.height / 2;
                setTarget({
                  area: a,
                  beforeId: before ? b.id : (list[i + 1]?.id ?? null),
                });
              }}
              onDrop={drop}
            >
              {render(b, a)}
            </EditableBlock>
          </div>
        ))}
        {/* End of the column: drop here to put a block last. */}
        <div
          onDragOver={(e) => {
            if (!dragId) return;
            e.preventDefault();
            setTarget({ area: a, beforeId: null });
          }}
          onDrop={drop}
          className={`flex flex-col gap-2 ${dragId ? "min-h-16" : ""}`}
        >
          {dragId && target?.area === a && target.beforeId === null && line}
          {dragId && (
            <p className="rounded-xl border border-dashed border-black/20 dark:border-white/20 p-3 text-center text-xs text-zinc-600 dark:text-zinc-400">
              Drop here to put it at the end of the{" "}
              {a === "main" ? "main column" : "sidebar"}
            </p>
          )}
        </div>
      </>
    );
  };

  // Layout follows the width of this box (container queries), not the
  // screen, so the editor's side-by-side preview lays out like the real page.
  return (
    <div className="@container">
      <div
        className="grid grid-cols-1 gap-6 @3xl:grid-cols-[260px_minmax(0,1fr)]"
        style={{ ["--dz-accent" as string]: page.accent }}
        // In the editor's preview, links must not navigate away.
        onClickCapture={
          edit
            ? (e) => {
                if ((e.target as HTMLElement).closest("a")) e.preventDefault();
              }
            : undefined
        }
      >
        <aside className="flex flex-col gap-6 @max-3xl:order-2">
          <section className="dz-panel flex flex-col items-center p-5 text-center">
            <Link
              href="/clubs"
              className="flex items-center gap-1.5 self-start text-xs text-zinc-600 dark:text-zinc-400 hover:text-black dark:hover:text-white"
            >
              <ArrowLeft className="size-3" aria-hidden />
              All clubs
            </Link>
            <span
              className="mt-4 grid size-24 place-items-center overflow-hidden rounded-full border-2 bg-white text-2xl font-semibold text-[#18181b]"
              style={{ borderColor: page.accent }}
            >
              {logo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={logo} alt="" className="size-full object-cover" />
              ) : (
                club.name.slice(0, 2).toUpperCase()
              )}
            </span>
            <h2 className="mt-3 text-ui font-semibold leading-snug">
              {club.name}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">
              {page.tagline || "Student community"}
            </p>
          </section>
          {area("side")}
        </aside>

        <div className="flex min-w-0 flex-col gap-8 @max-3xl:order-1">
          <HeroBanner
            titleAs="h1"
            image={cover}
            eyebrow="Student community"
            tags={[
              `${events.length} event${events.length === 1 ? "" : "s"}`,
              "MLRIT",
            ]}
            title={club.name}
            description={
              page.tagline ||
              club.about ||
              `${club.name} is part of the MLRIT student community.`
            }
            primary={{
              label: "View events",
              href: "#club-events",
              icon: <CalendarDays className="size-3.5" aria-hidden />,
            }}
            secondary={{
              label: "Calendar",
              href: "/calendar",
              icon: (
                <CalendarPlus
                  className="size-3.5"
                  strokeWidth={1.8}
                  aria-hidden
                />
              ),
            }}
          />
          <span id="club-events" className="-mt-8 block scroll-mt-24" />
          {area("main")}
        </div>

        {open !== null && page.gallery[open] && (
          <Lightbox photo={page.gallery[open]} onClose={() => setOpen(null)} />
        )}
      </div>
    </div>
  );
}

/** A block in the editor preview: drag grip and actions on hover/focus. */
function EditableBlock({
  block: b,
  area,
  dragging,
  edit,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDrop,
  children,
}: {
  block: Block;
  area: Area;
  dragging: boolean;
  edit: PreviewEdit;
  onDragStart: () => void;
  onDragEnd: () => void;
  onDragOver: (e: React.DragEvent<HTMLDivElement>) => void;
  onDrop: (e: React.DragEvent) => void;
  children: React.ReactNode;
}) {
  // Only the grip starts a drag, so text and images inside stay selectable.
  const [armed, setArmed] = useState(false);
  const label = BLOCKS[b.type].label;
  const hasFields = BLOCKS[b.type].fields.length > 0;
  const btn =
    "grid size-7 place-items-center rounded-md text-zinc-200 hover:bg-white/15";
  return (
    <div
      draggable={armed}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", b.id);
        onDragStart();
      }}
      onDragEnd={() => {
        setArmed(false);
        onDragEnd();
      }}
      onDragOver={onDragOver}
      onDrop={onDrop}
      className={`group/blk relative rounded-xl outline-dashed outline-1 outline-offset-4 outline-transparent transition hover:outline-white/25 focus-within:outline-white/25 ${dragging ? "opacity-40" : ""}`}
    >
      <div className="absolute -top-3 right-1 z-10 flex items-center gap-0.5 rounded-lg border border-white/15 bg-neutral-900/95 px-1 py-0.5 opacity-0 shadow-lg transition-opacity group-hover/blk:opacity-100 group-focus-within/blk:opacity-100">
        <button
          type="button"
          aria-label={`Drag ${label}`}
          title="Drag to move"
          onPointerDown={() => setArmed(true)}
          onPointerUp={() => setArmed(false)}
          className={`${btn} cursor-grab active:cursor-grabbing`}
        >
          <GripVertical className="size-3.5" />
        </button>
        <span className="px-1 text-[11px] text-zinc-400">{label}</span>
        {hasFields && (
          <button
            type="button"
            aria-label={`Edit ${label}`}
            title="Edit"
            onClick={() => edit.onEdit(b.id)}
            className={btn}
          >
            <Pencil className="size-3.5" />
          </button>
        )}
        <button
          type="button"
          aria-label={b.visible ? `Hide ${label}` : `Show ${label}`}
          title={b.visible ? "Hide" : "Show"}
          onClick={() => edit.onToggle(b.id)}
          className={btn}
        >
          {b.visible ? (
            <Eye className="size-3.5" />
          ) : (
            <EyeOff className="size-3.5" />
          )}
        </button>
        <button
          type="button"
          aria-label={
            area === "main"
              ? `Move ${label} to sidebar`
              : `Move ${label} to main column`
          }
          title={area === "main" ? "Move to sidebar" : "Move to main column"}
          onClick={() => edit.onSwap(b.id)}
          className={btn}
        >
          <ArrowLeftRight className="size-3.5" />
        </button>
        <button
          type="button"
          aria-label={`Remove ${label}`}
          title="Remove"
          onClick={() => edit.onRemove(b.id)}
          className={`${btn} !text-red-400`}
        >
          <Trash2 className="size-3.5" />
        </button>
      </div>
      <div className={b.visible ? "" : "opacity-40"}>
        {children ?? (
          <p className="rounded-xl border border-dashed border-black/20 dark:border-white/20 p-4 text-center text-xs text-zinc-600 dark:text-zinc-400">
            {label}: nothing to show yet
            {hasFields ? " — click edit to fill it in." : "."}
          </p>
        )}
      </div>
      {!b.visible && (
        <p className="mt-1 text-center text-[11px] text-zinc-600 dark:text-zinc-500">
          Hidden from students
        </p>
      )}
    </div>
  );
}

function Section({
  title,
  count,
  side,
  children,
}: {
  title?: string;
  count?: number;
  side?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section>
      {title && (
        <div className="mb-3 flex items-center justify-between">
          <h2 className={`${side ? "text-base" : "text-lg"} font-semibold`}>
            {title}
          </h2>
          {count !== undefined && <span className="dz-chip">{count}</span>}
        </div>
      )}
      {children}
    </section>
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
      onClick={onClose}
      className="fixed inset-0 z-50 grid place-items-center bg-black/85 p-4"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="absolute right-4 top-4 grid size-10 place-items-center rounded-full bg-white/10 text-white"
      >
        <X className="size-5" aria-hidden />
      </button>
      <figure onClick={(e) => e.stopPropagation()} className="max-w-4xl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={photo.url}
          alt={photo.caption}
          className="max-h-[80dvh] w-auto rounded-xl object-contain"
        />
        {photo.caption && (
          <figcaption className="mt-3 text-center text-sm text-zinc-300">
            {photo.caption}
          </figcaption>
        )}
      </figure>
    </div>
  );
}
