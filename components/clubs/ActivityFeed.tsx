"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CalendarDays, Pin, Sparkles } from "lucide-react";
import {
  ACTIVITY_CATEGORIES,
  categoryLabel,
  type Activity,
  type ActivityMedia,
} from "@/lib/clubs/activity";
import { useSessionState } from "@/lib/session-state";

type Feed = { available: boolean; pinned: Activity[]; rest: Activity[] };

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
const monthKey = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { month: "long", year: "numeric" });

/** Fetches a club's public feed. `limit` trims it (for the Overview). */
export function useClubActivity(clubId: string) {
  const [feed, setFeed] = useSessionState<Feed | null>(
    `club-feed:${clubId}`,
    null
  );
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let off = false;
    fetch(`/api/clubs/${clubId}/activity`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("feed"))))
      .then((j) => !off && setFeed(j.data))
      .catch(() => !off && setFailed(true));
    return () => {
      off = true;
    };
  }, [clubId, setFeed]);
  return { feed, failed: failed && !feed };
}

/** The club's timeline: pinned posts on top, then newest first by month. */
export function ActivityFeed({
  feed,
  failed,
  onPhoto,
}: {
  feed: Feed | null;
  failed: boolean;
  onPhoto: (p: ActivityMedia) => void;
}) {
  const [category, setCategory] = useState("all");

  const all = useMemo(
    () => (feed ? [...feed.pinned, ...feed.rest] : []),
    [feed]
  );
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const a of all) m.set(a.category, (m.get(a.category) ?? 0) + 1);
    return m;
  }, [all]);
  const match = (a: Activity) => category === "all" || a.category === category;
  const pinned = (feed?.pinned ?? []).filter(match);
  const rest = (feed?.rest ?? []).filter(match);

  const months = useMemo(() => {
    const groups: { key: string; items: Activity[] }[] = [];
    for (const a of rest) {
      const k = monthKey(a.publish_at);
      const last = groups[groups.length - 1];
      if (last?.key === k) last.items.push(a);
      else groups.push({ key: k, items: [a] });
    }
    return groups;
  }, [rest]);

  if (failed)
    return (
      <p className="text-sm text-[var(--dz-muted)]">
        The activity feed couldn&apos;t load right now.
      </p>
    );
  if (!feed)
    return (
      <div className="flex flex-col gap-3">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-24 animate-pulse rounded-xl bg-[var(--dz-surface-2)]"
          />
        ))}
      </div>
    );

  return (
    <div className="flex flex-col gap-8">
      {all.length > 0 && (
        <div
          role="group"
          aria-label="Filter by type"
          className="dz-scroll -mx-1 flex gap-2 overflow-x-auto px-1 pb-1"
        >
          {[{ value: "all", label: "All" }, ...ACTIVITY_CATEGORIES]
            .filter((c) => c.value === "all" || counts.get(c.value))
            .map((c) => {
              const on = category === c.value;
              return (
                <button
                  key={c.value}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setCategory(c.value)}
                  className={`dz-chip !h-8 shrink-0 !px-3 transition-colors ${
                    on
                      ? "!border-[var(--dz-text)] !text-[var(--dz-text)]"
                      : "hover:!text-[var(--dz-text)]"
                  }`}
                >
                  {c.label}
                  <span className="text-[var(--dz-faint)]">
                    {c.value === "all" ? all.length : counts.get(c.value)}
                  </span>
                </button>
              );
            })}
        </div>
      )}

      {pinned.length > 0 && (
        <section aria-labelledby="pinned-h">
          <h3
            id="pinned-h"
            className="mb-3 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-[var(--dz-muted)]"
          >
            <Pin className="size-3.5" aria-hidden />
            Pinned
          </h3>
          <ul className="flex flex-col gap-3">
            {pinned.map((a) => (
              <li
                key={a.id}
                className="rounded-xl border bg-[var(--dz-surface-1)] p-4 sm:p-5"
                style={{
                  borderColor:
                    "color-mix(in srgb, var(--club-accent) 45%, transparent)",
                }}
              >
                <Post a={a} onPhoto={onPhoto} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {months.length === 0 && pinned.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[var(--dz-border-strong)] px-4 py-8 text-center text-sm text-[var(--dz-muted)]">
          {category === "all"
            ? "No activity yet."
            : "Nothing in this category yet."}
        </p>
      ) : (
        months.map((m) => (
          <section key={m.key} aria-label={m.key}>
            <h3 className="mb-4 text-sm font-semibold">{m.key}</h3>
            <ol className="relative ml-[7px] border-l border-[var(--dz-border-strong)]">
              {m.items.map((a) => (
                <li key={a.id} className="relative pb-7 pl-6 last:pb-0">
                  <span
                    aria-hidden
                    className={`absolute -left-[5px] top-1.5 size-[9px] rounded-full ring-4 ring-[var(--dz-bg,#0b0b0f)] ${
                      a.auto ? "bg-[var(--dz-muted)]" : ""
                    }`}
                    style={
                      a.auto ? undefined : { background: "var(--club-accent)" }
                    }
                  />
                  <Post a={a} onPhoto={onPhoto} />
                </li>
              ))}
            </ol>
          </section>
        ))
      )}
    </div>
  );
}

function Post({
  a,
  onPhoto,
}: {
  a: Activity;
  onPhoto: (p: ActivityMedia) => void;
}) {
  const [open, setOpen] = useState(false);
  const long = a.body.length > 320;
  const shown = a.media.slice(0, 4);
  return (
    <article>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--dz-muted)]">
        <span className="font-medium text-[var(--dz-text)]">
          {categoryLabel(a.category)}
        </span>
        <span aria-hidden>·</span>
        <time dateTime={a.publish_at}>{when(a.publish_at)}</time>
        {a.auto ? (
          <span className="flex items-center gap-1">
            <span aria-hidden>·</span>
            <Sparkles className="size-3" aria-hidden />
            From EMS records
          </span>
        ) : (
          a.posted_by_name && (
            <>
              <span aria-hidden>·</span>
              <span>by {a.posted_by_name}</span>
            </>
          )
        )}
      </p>
      <h4 className="mt-1 font-semibold leading-snug">{a.title}</h4>
      {a.body && (
        <div className="mt-1.5 text-sm leading-relaxed text-[var(--dz-muted)]">
          <p
            className={`whitespace-pre-line ${long && !open ? "line-clamp-4" : ""}`}
          >
            {a.body}
          </p>
          {long && (
            <button
              type="button"
              onClick={() => setOpen(!open)}
              className="mt-1 text-xs font-medium text-[var(--dz-text)] hover:underline"
            >
              {open ? "Show less" : "Read more"}
            </button>
          )}
        </div>
      )}
      {shown.length > 0 && (
        <ul
          className={`mt-3 grid max-w-xl gap-2 ${
            shown.length === 1 ? "grid-cols-1" : "grid-cols-2"
          }`}
        >
          {shown.map((m, i) => (
            <li key={m.url + i} className="relative">
              <button
                type="button"
                onClick={() => onPhoto(m)}
                className="block w-full overflow-hidden rounded-lg border border-[var(--dz-border)]"
                aria-label={m.caption || `Open photo ${i + 1}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={m.url}
                  alt={m.caption}
                  loading="lazy"
                  className={`w-full object-cover ${shown.length === 1 ? "aspect-[16/9]" : "aspect-[4/3]"}`}
                />
                {i === 3 && a.media.length > 4 && (
                  <span className="absolute inset-0 grid place-items-center rounded-lg bg-black/55 text-lg font-semibold text-white">
                    +{a.media.length - 4}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
      {a.event && (
        <Link
          href={`/events/${a.event.id}`}
          className="mt-3 inline-flex max-w-full items-center gap-2 rounded-lg border border-[var(--dz-border)] px-3 py-2 text-xs hover:border-[var(--dz-border-strong)]"
        >
          <CalendarDays
            className="size-3.5 shrink-0 text-[var(--dz-muted)]"
            aria-hidden
          />
          <span className="truncate font-medium">{a.event.name}</span>
          {a.event.start_datetime && (
            <span className="shrink-0 text-[var(--dz-muted)]">
              {new Date(a.event.start_datetime).toLocaleDateString("en-IN", {
                day: "numeric",
                month: "short",
              })}
            </span>
          )}
        </Link>
      )}
    </article>
  );
}
