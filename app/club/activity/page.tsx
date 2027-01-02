"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import {
  CalendarClock,
  ImagePlus,
  Loader2,
  Megaphone,
  Pencil,
  Pin,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { EmptyCard, Page } from "@/components/shell/Page";
import { clubApi } from "@/components/club/clubApi";
import { MAX_PHOTO_MB, uploadClubPhoto } from "@/lib/clubs/upload";
import {
  ACTIVITY_CATEGORIES,
  ACTIVITY_LIMITS,
  categoryLabel,
  type Activity,
  type ActivityCategory,
  type ActivityMedia,
} from "@/lib/clubs/activity";
import { useSessionState } from "@/lib/session-state";

type EventOpt = { id: string; name: string; start_datetime: string | null };
type Draft = {
  id: string | null;
  category: ActivityCategory;
  title: string;
  body: string;
  media: ActivityMedia[];
  pinned: boolean;
  event_id: string;
  schedule: boolean;
  /** datetime-local value (local time). */
  at: string;
};
type View = "all" | "live" | "scheduled" | "pinned";

const empty = (): Draft => ({
  id: null,
  category: "announcement",
  title: "",
  body: "",
  media: [],
  pinned: false,
  event_id: "",
  schedule: false,
  at: "",
});

/** ISO → value for <input type="datetime-local"> in local time. */
const toLocal = (iso: string) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
};
const fmt = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

/** Club posts for the public Activity feed: write, schedule, pin, edit. */
export default function ClubActivityPage() {
  const { data: session } = useSession();
  const clubId = session?.user?.id ?? null;
  const [posts, setPosts] = useSessionState<Activity[] | null>(
    "club:activity",
    null
  );
  const [events, setEvents] = useSessionState<EventOpt[]>(
    "club:event-options",
    []
  );
  const [available, setAvailable] = useSessionState(
    "club:activity:available",
    true
  );
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useSessionState<Draft | null>(
    "club:activity:draft",
    null
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [view, setView] = useState<View>("all");
  const [now, setNow] = useState(() => Date.now());
  const formRef = useRef<HTMLFormElement>(null);

  const load = useCallback(() => {
    clubApi<{ available: boolean; posts: Activity[]; events: EventOpt[] }>(
      "/api/club/activity"
    )
      .then((d) => {
        setAvailable(d.available);
        setPosts(d.posts);
        setEvents(d.events);
        setNow(Date.now());
      })
      .catch((e: Error) => setError(e.message));
  }, [setAvailable, setEvents, setPosts]);

  useEffect(load, [load]);

  const isLive = useCallback(
    (a: Activity) => Date.parse(a.publish_at) <= now,
    [now]
  );
  const shown = useMemo(
    () =>
      (posts ?? []).filter((a) =>
        view === "live"
          ? isLive(a)
          : view === "scheduled"
            ? !isLive(a)
            : view === "pinned"
              ? a.pinned
              : true
      ),
    [posts, view, isLive]
  );
  const count = (v: View) =>
    (posts ?? []).filter((a) =>
      v === "live"
        ? isLive(a)
        : v === "scheduled"
          ? !isLive(a)
          : v === "pinned"
            ? a.pinned
            : true
    ).length;

  const open = (d: Draft) => {
    setDraft(d);
    setError(null);
    requestAnimationFrame(() =>
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
    );
  };
  const edit = (a: Activity) =>
    open({
      id: a.id,
      category: a.category,
      title: a.title,
      body: a.body,
      media: a.media,
      pinned: a.pinned,
      event_id: a.event?.id ?? "",
      schedule: !isLive(a),
      at: toLocal(a.publish_at),
    });

  const addPhotos = async (files: File[]) => {
    if (!draft || !clubId) return;
    const room = ACTIVITY_LIMITS.media - draft.media.length;
    if (room <= 0)
      return setError(`Up to ${ACTIVITY_LIMITS.media} photos a post.`);
    setBusy("upload");
    setError(null);
    try {
      const urls: string[] = [];
      for (const f of files.slice(0, room))
        urls.push(await uploadClubPhoto(clubId, f, "activity"));
      setDraft((d) =>
        d
          ? {
              ...d,
              media: [...d.media, ...urls.map((url) => ({ url, caption: "" }))],
            }
          : d
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(null);
    }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    if (draft.schedule && !draft.at) return setError("Pick when to publish.");
    if (draft.schedule && Date.parse(draft.at) <= Date.now())
      return setError("A scheduled time must be in the future.");
    setBusy("save");
    setError(null);
    try {
      const body = JSON.stringify({
        category: draft.category,
        title: draft.title,
        body: draft.body,
        media: draft.media,
        pinned: draft.pinned,
        event_id: draft.event_id || null,
        // Editing a live post without scheduling keeps its original time.
        publish_at: draft.schedule
          ? new Date(draft.at).toISOString()
          : draft.id
            ? (posts?.find((p) => p.id === draft.id && isLive(p))?.publish_at ??
              new Date().toISOString())
            : undefined,
      });
      const { post } = await clubApi<{ post: Activity }>(
        draft.id ? `/api/club/activity?id=${draft.id}` : "/api/club/activity",
        { method: draft.id ? "PATCH" : "POST", body }
      );
      setPosts((list) =>
        draft.id
          ? (list ?? []).map((p) => (p.id === post.id ? post : p))
          : [post, ...(list ?? [])]
      );
      setNow(Date.now());
      setDraft(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
    } finally {
      setBusy(null);
    }
  };

  const remove = async (a: Activity) => {
    if (!confirm(`Delete "${a.title}"? This can't be undone.`)) return;
    setBusy(`del:${a.id}`);
    try {
      await clubApi(`/api/club/activity?id=${a.id}`, { method: "DELETE" });
      setPosts((list) => (list ?? []).filter((p) => p.id !== a.id));
      if (draft?.id === a.id) setDraft(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not delete");
    } finally {
      setBusy(null);
    }
  };

  const togglePin = async (a: Activity) => {
    setBusy(`pin:${a.id}`);
    try {
      const { post } = await clubApi<{ post: Activity }>(
        `/api/club/activity?id=${a.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            category: a.category,
            title: a.title,
            body: a.body,
            media: a.media,
            pinned: !a.pinned,
            event_id: a.event?.id ?? null,
            publish_at: a.publish_at,
          }),
        }
      );
      setPosts((list) =>
        (list ?? []).map((p) => (p.id === post.id ? post : p))
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update");
    } finally {
      setBusy(null);
    }
  };

  return (
    <Page
      title="Activity"
      sub="Posts on your public club page. New events, finished events and results are added automatically."
      action={
        available && !draft ? (
          <button
            type="button"
            className="og-btn h-10 px-4"
            onClick={() => open(empty())}
          >
            <Plus className="size-4" aria-hidden />
            New post
          </button>
        ) : null
      }
    >
      {!available && (
        <div className="og-note og-note--info p-4 text-sm">
          Posts need a one-time database update (the{" "}
          <code>club_activities</code> table). Ask the admin to apply it.
        </div>
      )}
      {error && <p className="text-sm text-red-300">{error}</p>}

      {draft && (
        <form
          ref={formRef}
          onSubmit={save}
          className="og-paper scroll-mt-24 rounded-xl p-4 sm:p-5"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold">
              {draft.id ? "Edit post" : "New post"}
            </h2>
            <button
              type="button"
              aria-label="Close"
              onClick={() => setDraft(null)}
              className="grid size-8 place-items-center rounded-md text-[var(--og-paper-muted)] hover:bg-white/5 max-md:size-11"
            >
              <X className="size-4" />
            </button>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-[200px_minmax(0,1fr)]">
            <label className="block">
              <span className="og-label">Type</span>
              <select
                value={draft.category}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    category: e.target.value as ActivityCategory,
                  })
                }
                className="og-input mt-1.5 h-10"
              >
                {ACTIVITY_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="og-label">Title</span>
              <input
                required
                value={draft.title}
                maxLength={ACTIVITY_LIMITS.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                className="og-input mt-1.5 h-10"
                placeholder="e.g. Arduino workshop: slides and photos"
              />
            </label>
          </div>

          <label className="mt-4 block">
            <span className="og-label">Details</span>
            <textarea
              value={draft.body}
              maxLength={ACTIVITY_LIMITS.body}
              rows={5}
              onChange={(e) => setDraft({ ...draft, body: e.target.value })}
              className="og-input mt-1.5"
              placeholder="What happened, what's next, who to contact…"
            />
          </label>

          <div className="mt-4">
            <span className="og-label">
              Photos{" "}
              <span className="font-normal text-[var(--og-paper-muted)]">
                {draft.media.length}/{ACTIVITY_LIMITS.media} · up to{" "}
                {MAX_PHOTO_MB} MB each
              </span>
            </span>
            <ul className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {draft.media.map((m, i) => (
                <li key={m.url} className="flex flex-col gap-1.5">
                  <div className="relative">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={m.url}
                      alt=""
                      className="aspect-[4/3] w-full rounded-lg object-cover"
                    />
                    <button
                      type="button"
                      aria-label={`Remove photo ${i + 1}`}
                      onClick={() =>
                        setDraft({
                          ...draft,
                          media: draft.media.filter((_, j) => j !== i),
                        })
                      }
                      className="absolute right-1.5 top-1.5 grid size-7 place-items-center rounded-full bg-black/60 max-md:size-10 text-white hover:bg-black/80"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                  <input
                    value={m.caption}
                    maxLength={ACTIVITY_LIMITS.caption}
                    aria-label={`Caption for photo ${i + 1}`}
                    placeholder="Caption"
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        media: draft.media.map((x, j) =>
                          j === i ? { ...x, caption: e.target.value } : x
                        ),
                      })
                    }
                    className="og-input h-8 text-xs"
                  />
                </li>
              ))}
              {draft.media.length < ACTIVITY_LIMITS.media && (
                <li>
                  <label
                    className={`grid aspect-[4/3] cursor-pointer place-items-center rounded-lg border border-dashed border-[var(--og-paper-line)] text-xs text-[var(--og-paper-muted)] hover:border-white/25 hover:text-[var(--og-paper-text)] ${busy === "upload" ? "pointer-events-none opacity-60" : ""}`}
                  >
                    <span className="flex flex-col items-center gap-1.5">
                      {busy === "upload" ? (
                        <Loader2 className="size-5 animate-spin" aria-hidden />
                      ) : (
                        <ImagePlus className="size-5" aria-hidden />
                      )}
                      Add photos
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="sr-only"
                      onChange={(e) => {
                        void addPhotos(Array.from(e.target.files ?? []));
                        e.target.value = "";
                      }}
                    />
                  </label>
                </li>
              )}
            </ul>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="og-label">Related event (optional)</span>
              <select
                value={draft.event_id}
                onChange={(e) =>
                  setDraft({ ...draft, event_id: e.target.value })
                }
                className="og-input mt-1.5 h-10"
              >
                <option value="">None</option>
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.name}
                  </option>
                ))}
              </select>
            </label>
            <fieldset>
              <legend className="og-label">Publish</legend>
              <div className="mt-1.5 flex flex-wrap items-center gap-3">
                <div className="og-seg" role="group" aria-label="When">
                  <button
                    type="button"
                    aria-pressed={!draft.schedule}
                    onClick={() => setDraft({ ...draft, schedule: false })}
                  >
                    Now
                  </button>
                  <button
                    type="button"
                    aria-pressed={draft.schedule}
                    onClick={() => setDraft({ ...draft, schedule: true })}
                  >
                    Schedule
                  </button>
                </div>
                {draft.schedule && (
                  <input
                    type="datetime-local"
                    aria-label="Publish at"
                    value={draft.at}
                    min={toLocal(new Date().toISOString())}
                    onChange={(e) => setDraft({ ...draft, at: e.target.value })}
                    className="og-input h-10 w-auto"
                  />
                )}
              </div>
            </fieldset>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--og-paper-line)] pt-4">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={draft.pinned}
                onChange={(e) =>
                  setDraft({ ...draft, pinned: e.target.checked })
                }
                className="accent-[#6d5ee8]"
              />
              Pin to the top of the feed
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                className="og-ghost h-10 px-4"
                onClick={() => setDraft(null)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="og-btn h-10 px-4"
                disabled={busy !== null}
              >
                {busy === "save" && (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                )}
                {draft.schedule
                  ? "Schedule post"
                  : draft.id
                    ? "Save changes"
                    : "Publish post"}
              </button>
            </div>
          </div>
        </form>
      )}

      {available && (
        <>
          <div
            className="og-seg w-fit max-w-full overflow-x-auto max-md:[&>button]:shrink-0"
            role="group"
            aria-label="Show"
          >
            {(
              [
                ["all", "All"],
                ["live", "Published"],
                ["scheduled", "Scheduled"],
                ["pinned", "Pinned"],
              ] as const
            ).map(([v, label]) => (
              <button
                key={v}
                type="button"
                aria-pressed={view === v}
                onClick={() => setView(v)}
              >
                {label} <span>{posts ? count(v) : ""}</span>
              </button>
            ))}
          </div>

          <ul className="og-paper divide-y divide-[var(--og-paper-line)] overflow-hidden rounded-xl">
            {!posts ? (
              <li className="h-32 animate-pulse" />
            ) : shown.length === 0 ? (
              <li>
                <EmptyCard
                  bare
                  Icon={Megaphone}
                  title={posts.length ? "Nothing here" : "No posts yet"}
                  text={
                    posts.length
                      ? undefined
                      : "Your first one shows on your club page."
                  }
                />
              </li>
            ) : (
              shown.map((a) => {
                const live = isLive(a);
                return (
                  <li
                    key={a.id}
                    className="flex gap-x-4 gap-y-1 px-4 py-3.5 max-sm:flex-wrap max-sm:gap-x-3"
                  >
                    {a.media[0] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={a.media[0].url}
                        alt=""
                        className="size-16 shrink-0 rounded-lg object-cover max-sm:size-14"
                      />
                    ) : (
                      <span className="grid size-16 shrink-0 place-items-center rounded-lg bg-white/[0.03] text-[10px] uppercase tracking-wider text-[var(--og-paper-muted)] max-sm:hidden">
                        {categoryLabel(a.category).slice(0, 8)}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2 text-xs text-[var(--og-paper-muted)]">
                        <span>{categoryLabel(a.category)}</span>
                        {live ? (
                          <span>· {fmt(a.publish_at)}</span>
                        ) : (
                          <span className="og-pill og-pill--warn">
                            <CalendarClock className="size-3" aria-hidden />
                            Scheduled {fmt(a.publish_at)}
                          </span>
                        )}
                        {a.pinned && (
                          <span className="og-pill">
                            <Pin className="size-3" aria-hidden />
                            Pinned
                          </span>
                        )}
                        {a.media.length > 1 && (
                          <span>· {a.media.length} photos</span>
                        )}
                      </p>
                      <p className="mt-1 font-medium max-sm:line-clamp-2 sm:truncate">
                        {a.title}
                      </p>
                      {a.event && (
                        <p className="truncate text-xs text-[var(--og-paper-muted)]">
                          Linked to {a.event.name}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-start gap-1 max-sm:-mb-2 max-sm:w-full max-sm:justify-end">
                      <IconBtn
                        label={a.pinned ? "Unpin" : "Pin"}
                        disabled={busy !== null}
                        onClick={() => togglePin(a)}
                        active={a.pinned}
                      >
                        <Pin className="size-4" />
                      </IconBtn>
                      <IconBtn
                        label="Edit"
                        disabled={busy !== null}
                        onClick={() => edit(a)}
                      >
                        <Pencil className="size-4" />
                      </IconBtn>
                      <IconBtn
                        label="Delete"
                        danger
                        disabled={busy !== null}
                        onClick={() => remove(a)}
                      >
                        <Trash2 className="size-4" />
                      </IconBtn>
                    </div>
                  </li>
                );
              })
            )}
          </ul>
        </>
      )}
    </Page>
  );
}

function IconBtn({
  label,
  danger,
  active,
  disabled,
  onClick,
  children,
}: {
  label: string;
  danger?: boolean;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={`grid size-8 place-items-center rounded-md disabled:opacity-40 max-md:size-11 ${
        active ? "text-[var(--og-violet-2)]" : "text-[var(--og-paper-muted)]"
      } ${danger ? "hover:bg-red-500/10 hover:text-red-300" : "hover:bg-white/5 hover:text-[var(--og-paper-text)]"}`}
    >
      {children}
    </button>
  );
}
