"use client";

import type React from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUp,
  ExternalLink,
  Eye,
  Laptop,
  Plus,
  Smartphone,
  Trash2,
  X,
} from "lucide-react";
import logger from "@/lib/logger";
import { supabase } from "@/lib/supabase/browserClient";
import { db } from "@/lib/data/client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { GradientButton } from "@/components/ui/gradient-button";
import type { DiscoverEvent } from "@/components/discover/types";
import { ClubPageView, type ClubInfo } from "@/components/clubs/ClubPageView";
import {
  ACCENTS,
  LIMITS,
  defaultBlocks,
  addBlock,
  applyPreset,
  LAYOUT_PRESETS,
  matchPreset,
  type LayoutPreset,
  defaultClubPage,
  emptyPastEvent,
  moveTo,
  normalizeClubPage,
  removeBlock,
  setArea,
  updateBlock,
  type ClubPageSettings,
  type PastEvent,
  CLUB_CATEGORIES,
  TEAM_POSITIONS,
  ACHIEVEMENT_KINDS,
  type TeamMember,
  type Achievement,
} from "@/lib/clubs/page-settings";
import { MAX_PHOTO_MB, uploadClubPhoto } from "@/lib/clubs/upload";
import {
  ClubBlockBuilder,
  FilePick,
  IconBtn,
} from "@/components/organizer/ClubBlockBuilder";
import {
  readSessionState,
  useSessionLoading,
  useSessionState,
} from "@/lib/session-state";

const SELECT =
  "mt-1 h-9 w-full rounded-md border border-neutral-300 dark:border-neutral-600 bg-transparent px-2 text-sm disabled:opacity-50 [&>option]:bg-white dark:[&>option]:bg-neutral-900";

type Draft = { about: string; avatar_url: string; page: ClubPageSettings };

/**
 * The club's own editor for its public page (/clubs/<name>): logo, cover,
 * tagline, about, highlights, photo gallery, links, accent colour and the
 * layout: which blocks go where (ClubBlockBuilder). A live preview shows
 * exactly what students will see.
 */
export function ClubPageEditor({
  clubId,
  onSaved,
}: {
  clubId: string;
  onSaved?: (v: { about: string; avatar_url: string | null }) => void;
}) {
  const [club, setClub] = useSessionState<ClubInfo | null>(
    `club-page:${clubId}`,
    null
  );
  const [events, setEvents] = useSessionState<DiscoverEvent[]>(
    `club-page:${clubId}:events`,
    []
  );
  const [saved, setSaved] = useSessionState<Draft | null>(
    `club-page:${clubId}:saved`,
    null
  );
  const [draft, setDraft] = useSessionState<Draft | null>(
    `club-page:${clubId}:draft`,
    null
  );
  const [loading, setLoading] = useSessionLoading(
    `club-page:${clubId}:loading`,
    true
  );
  const [noColumn, setNoColumn] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [highlight, setHighlight] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [openPast, setOpenPast] = useState<number | null>(null);
  const [openTeam, setOpenTeam] = useState<number | null>(null);
  const [openWin, setOpenWin] = useState<number | null>(null);
  const [objective, setObjective] = useState("");
  const [device, setDevice] = useState<"laptop" | "phone">("laptop");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [isMac] = useState(
    () =>
      typeof navigator !== "undefined" &&
      /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)
  );
  const [now] = useState(() => Date.now());

  const load = useCallback(async () => {
    setLoading(true);
    const cols =
      "id,name,about,avatar_url,faculty_coordinator,faculty_coordinator_designation";
    let res = await supabase
      .from("clubs")
      .select(`${cols},page`)
      .eq("id", clubId)
      .maybeSingle();
    if (res.error) {
      // clubs.page not added yet (migration pending).
      setNoColumn(true);
      res = await supabase
        .from("clubs")
        .select(cols)
        .eq("id", clubId)
        .maybeSingle();
    }
    const row = res.data as (ClubInfo & { page?: unknown }) | null;
    const info: ClubInfo = row ?? {
      id: clubId,
      name: "Your club",
      about: null,
      avatar_url: null,
    };
    const d: Draft = {
      about: info.about ?? "",
      avatar_url: info.avatar_url ?? "",
      page: normalizeClubPage(row?.page),
    };
    // Coming back with unsaved changes, or a failed refresh: keep the draft.
    const was = readSessionState<Draft | null>(`club-page:${clubId}:saved`);
    const typed = readSessionState<Draft | null>(`club-page:${clubId}:draft`);
    if (res.error && was) return;
    setClub(info);
    setSaved(d);
    if (!was || !typed || JSON.stringify(typed) === JSON.stringify(was))
      setDraft(d);

    const { data: ev } = await supabase
      .from("events")
      .select(
        "id,name,description,start_datetime,event_type,theme,venue,city,banners,theme_colors"
      )
      .eq("club_id", clubId)
      .order("start_datetime", { ascending: true });
    setEvents(
      ((ev as Omit<DiscoverEvent, "club">[]) || []).map((e) => ({
        ...e,
        club: { name: info.name },
      }))
    );
    setLoading(false);
  }, [clubId, setClub, setDraft, setEvents, setLoading, setSaved]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const dirty = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(saved),
    [draft, saved]
  );

  // Warn before closing or reloading with unsaved changes. Inside the app the
  // draft stays in memory.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // Alt+Shift+P (⌥⇧P on Mac) opens/closes the preview; Esc closes it.
  // e.code, so it works on Mac too (⌥ changes the typed letter).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && e.shiftKey && e.code === "KeyP") {
        e.preventDefault();
        setPreviewOpen((o) => !o);
      } else if (e.key === "Escape") {
        setPreviewOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!previewOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [previewOpen]);

  if (loading || !draft || !club) {
    return (
      <p className="py-16 text-center text-sm text-neutral-600 dark:text-neutral-400">
        Loading club page…
      </p>
    );
  }

  const page = draft.page;
  const setPage = (p: Partial<ClubPageSettings>) =>
    setDraft({ ...draft, page: { ...page, ...p } });
  const setLink = (k: keyof ClubPageSettings["links"], v: string) =>
    setPage({ links: { ...page.links, [k]: v } });

  const upload = async (kind: "logo" | "cover" | "gallery", files: File[]) => {
    if (!files.length) return;
    setNote(null);
    setBusy(kind);
    try {
      if (kind === "gallery") {
        const room = LIMITS.gallery - page.gallery.length;
        const list = files.slice(0, room);
        if (room <= 0)
          throw new Error(`Gallery holds up to ${LIMITS.gallery} photos.`);
        const urls: string[] = [];
        for (const f of list) urls.push(await uploadClubPhoto(clubId, f, kind));
        setPage({
          gallery: [
            ...page.gallery,
            ...urls.map((url) => ({ url, caption: "" })),
          ],
        });
        if (files.length > list.length)
          setNote({
            ok: false,
            text: `Only ${list.length} added: the gallery holds up to ${LIMITS.gallery} photos.`,
          });
      } else {
        const url = await uploadClubPhoto(clubId, files[0], kind);
        if (kind === "logo") setDraft({ ...draft, avatar_url: url });
        else setPage({ cover_url: url });
      }
    } catch (e) {
      setNote({
        ok: false,
        text: e instanceof Error ? e.message : "Upload failed.",
      });
    } finally {
      setBusy(null);
    }
  };

  const save = async () => {
    setNote(null);
    setBusy("save");
    try {
      const clean = normalizeClubPage(draft.page);
      const values: Record<string, unknown> = {
        about: draft.about.trim(),
        avatar_url: draft.avatar_url || null,
      };
      if (!noColumn) values.page = clean;
      const { error } = await db.from("clubs").update(values).eq("id", clubId);
      if (error) throw error;
      const next = { ...draft, about: draft.about.trim(), page: clean };
      setDraft(next);
      setSaved(next);
      setClub({
        ...club,
        about: next.about,
        avatar_url: next.avatar_url || null,
      });
      setNote({
        ok: true,
        text: noColumn
          ? "About and logo saved. Photos, links and layout need the database update first."
          : "Club page saved. Students see it now.",
      });
      onSaved?.({ about: next.about, avatar_url: next.avatar_url || null });
    } catch (e) {
      logger.error("[club-page] save failed:", e);
      setNote({
        ok: false,
        text: e instanceof Error ? `Save failed: ${e.message}` : "Save failed.",
      });
    } finally {
      setBusy(null);
    }
  };

  const addHighlight = () => {
    const h = highlight.trim().slice(0, LIMITS.highlight);
    if (
      !h ||
      page.highlights.includes(h) ||
      page.highlights.length >= LIMITS.highlights
    )
      return;
    setPage({ highlights: [...page.highlights, h] });
    setHighlight("");
  };

  const addObjective = () => {
    const o = objective.trim().slice(0, LIMITS.objective);
    if (
      !o ||
      page.objectives.includes(o) ||
      page.objectives.length >= LIMITS.objectives
    )
      return;
    setPage({ objectives: [...page.objectives, o] });
    setObjective("");
  };

  /** Uploads one photo for a list row, then hands back its URL. */
  const uploadInto = async (
    key: string,
    f: File,
    kind: "team" | "achievement",
    done: (url: string) => void
  ) => {
    setNote(null);
    setBusy(key);
    try {
      done(await uploadClubPhoto(clubId, f, kind));
    } catch (e) {
      setNote({
        ok: false,
        text: e instanceof Error ? e.message : "Upload failed.",
      });
    } finally {
      setBusy(null);
    }
  };

  const previewClub: ClubInfo = {
    ...club,
    about: draft.about.trim() || null,
    avatar_url: draft.avatar_url || null,
  };

  return (
    <>
      {/* ── Editor ─────────────────────────────────────────────── */}
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">Club page</h1>
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              What students see when they open your club.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href={`/clubs/${encodeURIComponent(club.name)}`}
              target="_blank"
              className="flex items-center gap-1 text-sm text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white max-md:min-h-11"
            >
              Open public page
              <ExternalLink className="size-3.5" aria-hidden />
            </Link>
            <Button
              variant="outline"
              className="border-neutral-300 dark:border-neutral-600"
              onClick={() => setPreviewOpen(true)}
              aria-keyshortcuts="Alt+Shift+P"
            >
              <Eye className="mr-2 size-4" aria-hidden />
              Preview
              <span className="max-md:hidden">
                <Keys mac={isMac} />
              </span>
            </Button>
          </div>
        </div>

        <p className="flex flex-wrap items-center gap-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 max-md:hidden bg-black/[0.03] dark:bg-white/[0.03] px-3 py-2 text-sm text-neutral-700 dark:text-neutral-300">
          Tip: press <Keys mac={isMac} /> anytime to see your page as students
          will. Press <Kbd>Esc</Kbd> to come back.
        </p>

        {noColumn && (
          <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-200">
            Database update pending: you can edit About and the logo now.
            Photos, links and layout save after the clubs.page column is added.
          </p>
        )}

        <ol className="grid grid-cols-2 gap-2 text-xs text-neutral-700 dark:text-neutral-300 sm:grid-cols-4 lg:grid-cols-2">
          {[
            "Pick a layout below",
            "Add logo, about and photos",
            "Preview and drag blocks",
            "Press Save club page",
          ].map((t, i) => (
            <li
              key={t}
              className="flex items-center gap-2 rounded-lg border border-neutral-300 dark:border-neutral-700 px-2.5 py-2"
            >
              <span
                className="grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-semibold text-black"
                style={{ background: page.accent }}
              >
                {i + 1}
              </span>
              {t}
            </li>
          ))}
        </ol>

        <Group title="Choose a layout" hint="One click. Your content stays.">
          <ul className="grid grid-cols-2 gap-2">
            {LAYOUT_PRESETS.map((p) => {
              const active = matchPreset(page.blocks) === p.id;
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    disabled={noColumn}
                    aria-pressed={active}
                    onClick={() =>
                      setPage({ blocks: applyPreset(page.blocks, p) })
                    }
                    className={`flex h-full w-full flex-col gap-2 rounded-lg border p-2 text-left transition-colors disabled:opacity-40 ${active ? "border-black dark:border-white bg-black/[0.06] dark:bg-white/[0.06]" : "border-neutral-300 dark:border-neutral-700 hover:border-neutral-500"}`}
                  >
                    <PresetSketch preset={p} accent={page.accent} />
                    <span className="text-sm font-medium">{p.name}</span>
                    <span className="text-[11px] leading-snug text-neutral-600 dark:text-neutral-400">
                      {p.hint}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {matchPreset(page.blocks) === null && (
            <p className="mt-2 text-xs text-neutral-600 dark:text-neutral-400">
              Custom layout (you moved blocks yourself).
            </p>
          )}
        </Group>

        <Group title="Logo and cover">
          <p className="text-xs text-neutral-600 dark:text-neutral-400">
            Logo: square, 512 × 512 px. Cover: 21:9, 2100 × 900 px. Any other
            shape of cover shows whole, with blurred edges.
          </p>
          <div className="flex items-center gap-4">
            <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-full border border-neutral-300 dark:border-neutral-600 bg-white text-lg font-semibold text-black">
              {draft.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={draft.avatar_url}
                  alt=""
                  className="size-full object-cover"
                />
              ) : (
                club.name.slice(0, 2).toUpperCase()
              )}
            </span>
            <FilePick
              label="Change logo"
              busy={busy === "logo"}
              disabled={busy !== null}
              onFiles={(f) => upload("logo", f)}
            />
          </div>
          <div className="mt-3">
            <div className="relative aspect-[21/9] overflow-hidden rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-800">
              {page.cover_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={page.cover_url}
                  alt=""
                  className="size-full object-cover"
                />
              ) : (
                <p className="grid size-full place-items-center px-4 text-center text-xs text-neutral-600 dark:text-neutral-400">
                  No cover yet: your first gallery photo or event banner is
                  used.
                </p>
              )}
            </div>
            <div className="mt-2 flex gap-2">
              <FilePick
                label={page.cover_url ? "Change cover" : "Add cover"}
                busy={busy === "cover"}
                disabled={busy !== null || noColumn}
                onFiles={(f) => upload("cover", f)}
              />
              {page.cover_url && (
                <Button
                  variant="outline"
                  size="sm"
                  className="border-neutral-300 dark:border-neutral-600"
                  onClick={() => setPage({ cover_url: "" })}
                >
                  Remove
                </Button>
              )}
            </div>
          </div>
        </Group>

        <Group title="About">
          <Label htmlFor="cp-tagline" className="text-sm">
            Tagline
          </Label>
          <Input
            id="cp-tagline"
            value={page.tagline}
            maxLength={LIMITS.tagline}
            disabled={noColumn}
            onChange={(e) => setPage({ tagline: e.target.value })}
            placeholder="e.g. Building robots since 2018"
            className="mt-1 border-neutral-300 dark:border-neutral-600"
          />
          <Label htmlFor="cp-about" className="mt-3 block text-sm">
            About the club
          </Label>
          <Textarea
            id="cp-about"
            value={draft.about}
            onChange={(e) => setDraft({ ...draft, about: e.target.value })}
            rows={6}
            placeholder="What you do, who can join, what members get…"
            className="mt-1 border-neutral-300 dark:border-neutral-600"
          />
        </Group>

        <Group title="Club profile" hint="Shown in the header and directory">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="cp-category" className="text-sm">
                Category
              </Label>
              <select
                id="cp-category"
                value={page.category}
                disabled={noColumn}
                onChange={(e) =>
                  setPage({
                    category: e.target.value as ClubPageSettings["category"],
                  })
                }
                className={SELECT}
              >
                <option value="">Pick one</option>
                {CLUB_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="cp-est" className="text-sm">
                Established (year)
              </Label>
              <Input
                id="cp-est"
                inputMode="numeric"
                value={page.established}
                maxLength={4}
                disabled={noColumn}
                onChange={(e) =>
                  setPage({ established: e.target.value.replace(/\D/g, "") })
                }
                placeholder="2018"
                className="mt-1 h-9 border-neutral-300 dark:border-neutral-600"
              />
            </div>
          </div>
          <Label htmlFor="cp-president" className="mt-3 block text-sm">
            President
          </Label>
          <Input
            id="cp-president"
            value={page.president}
            maxLength={LIMITS.person}
            disabled={noColumn}
            onChange={(e) => setPage({ president: e.target.value })}
            placeholder="Leave empty to use the President from Core team"
            className="mt-1 h-9 border-neutral-300 dark:border-neutral-600"
          />
          <p className="mt-3 text-sm font-medium">
            Objectives{" "}
            <span className="text-xs font-normal text-neutral-600 dark:text-neutral-400">
              {page.objectives.length}/{LIMITS.objectives}
            </span>
          </p>
          {page.objectives.length > 0 && (
            <ol className="mt-2 flex flex-col gap-1.5">
              {page.objectives.map((o, i) => (
                <li key={o} className="flex items-center gap-1 text-sm">
                  <span className="w-5 shrink-0 text-xs text-neutral-600 dark:text-neutral-500">
                    {i + 1}.
                  </span>
                  <span className="min-w-0 flex-1">{o}</span>
                  <IconBtn
                    label="Move up"
                    disabled={i === 0}
                    onClick={() => {
                      const l = page.objectives.slice();
                      [l[i - 1], l[i]] = [l[i], l[i - 1]];
                      setPage({ objectives: l });
                    }}
                  >
                    <ArrowUp className="size-4" />
                  </IconBtn>
                  <IconBtn
                    label="Remove objective"
                    danger
                    onClick={() =>
                      setPage({
                        objectives: page.objectives.filter((_, j) => j !== i),
                      })
                    }
                  >
                    <Trash2 className="size-4" />
                  </IconBtn>
                </li>
              ))}
            </ol>
          )}
          <div className="mt-2 flex gap-2">
            <Input
              value={objective}
              aria-label="New objective"
              maxLength={LIMITS.objective}
              disabled={noColumn || page.objectives.length >= LIMITS.objectives}
              onChange={(e) => setObjective(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addObjective();
                }
              }}
              placeholder="e.g. Run a hands-on workshop every month"
              className="h-9 border-neutral-300 dark:border-neutral-600"
            />
            <Button
              variant="outline"
              className="h-9 border-neutral-300 dark:border-neutral-600"
              onClick={addObjective}
              disabled={noColumn || !objective.trim()}
              aria-label="Add objective"
            >
              <Plus className="size-4" />
            </Button>
          </div>
        </Group>

        <Group
          title="Highlights"
          hint={`Short facts shown as chips (up to ${LIMITS.highlights}).`}
        >
          <div className="flex gap-2">
            <Input
              value={highlight}
              maxLength={LIMITS.highlight}
              disabled={noColumn || page.highlights.length >= LIMITS.highlights}
              onChange={(e) => setHighlight(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addHighlight();
                }
              }}
              aria-label="New highlight"
              placeholder="e.g. Founded 2019"
              className="border-neutral-300 dark:border-neutral-600"
            />
            <Button
              variant="outline"
              className="border-neutral-300 dark:border-neutral-600"
              onClick={addHighlight}
              disabled={noColumn || !highlight.trim()}
              aria-label="Add highlight"
            >
              <Plus className="size-4" />
            </Button>
          </div>
          {page.highlights.length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-2">
              {page.highlights.map((h) => (
                <li
                  key={h}
                  className="flex items-center gap-1 rounded-full border border-neutral-300 dark:border-neutral-600 py-1 pl-3 pr-1 text-sm"
                >
                  {h}
                  <button
                    type="button"
                    aria-label={`Remove ${h}`}
                    onClick={() =>
                      setPage({
                        highlights: page.highlights.filter((x) => x !== h),
                      })
                    }
                    className="grid size-5 place-items-center rounded-full hover:bg-black/10 dark:hover:bg-white/10"
                  >
                    <X className="size-3" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Group>

        <Group
          title="Photo gallery"
          hint={`${page.gallery.length}/${LIMITS.gallery} photos · up to ${MAX_PHOTO_MB} MB each`}
        >
          <FilePick
            label="Add photos"
            multiple
            busy={busy === "gallery"}
            disabled={
              busy !== null || noColumn || page.gallery.length >= LIMITS.gallery
            }
            onFiles={(f) => upload("gallery", f)}
          />
          {page.gallery.length > 0 && (
            <ul className="mt-3 flex flex-col gap-2">
              {page.gallery.map((p, i) => (
                <li key={p.url} className="flex items-center gap-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={p.url}
                    alt=""
                    className="size-14 shrink-0 rounded-md object-cover"
                  />
                  <Input
                    value={p.caption}
                    maxLength={LIMITS.caption}
                    placeholder="Caption (optional)"
                    aria-label={`Caption for photo ${i + 1}`}
                    onChange={(e) =>
                      setPage({
                        gallery: page.gallery.map((g, j) =>
                          j === i ? { ...g, caption: e.target.value } : g
                        ),
                      })
                    }
                    className="h-9 border-neutral-300 dark:border-neutral-600"
                  />
                  <IconBtn
                    label="Move up"
                    disabled={i === 0}
                    onClick={() => {
                      const g = page.gallery.slice();
                      [g[i - 1], g[i]] = [g[i], g[i - 1]];
                      setPage({ gallery: g });
                    }}
                  >
                    <ArrowUp className="size-4" />
                  </IconBtn>
                  <IconBtn
                    label="Remove photo"
                    danger
                    onClick={() =>
                      setPage({
                        gallery: page.gallery.filter((_, j) => j !== i),
                      })
                    }
                  >
                    <Trash2 className="size-4" />
                  </IconBtn>
                </li>
              ))}
            </ul>
          )}
        </Group>

        <Group
          title="Past events"
          hint={`${page.past_events.length}/${LIMITS.pastEvents} · events you ran before EMS`}
        >
          {page.past_events.length > 0 && (
            <ul className="mb-2 flex flex-col gap-1.5">
              {page.past_events.map((ev, i) => (
                <PastEventRow
                  key={i}
                  ev={ev}
                  index={i}
                  count={page.past_events.length}
                  open={openPast === i}
                  disabled={noColumn || busy !== null}
                  busy={busy === `past-${i}`}
                  onToggle={() => setOpenPast(openPast === i ? null : i)}
                  onChange={(patch) =>
                    setPage({
                      past_events: page.past_events.map((x, j) =>
                        j === i ? { ...x, ...patch } : x
                      ),
                    })
                  }
                  onMove={(d) => {
                    const list = page.past_events.slice();
                    const j = i + d;
                    if (j < 0 || j >= list.length) return;
                    [list[i], list[j]] = [list[j], list[i]];
                    setPage({ past_events: list });
                    setOpenPast(openPast === i ? j : openPast);
                  }}
                  onRemove={() => {
                    setPage({
                      past_events: page.past_events.filter((_, j) => j !== i),
                    });
                    setOpenPast(null);
                  }}
                  onImage={async (f) => {
                    setNote(null);
                    setBusy(`past-${i}`);
                    try {
                      const url = await uploadClubPhoto(clubId, f, "past");
                      setPage({
                        past_events: page.past_events.map((x, j) =>
                          j === i ? { ...x, image: url } : x
                        ),
                      });
                    } catch (e) {
                      setNote({
                        ok: false,
                        text: e instanceof Error ? e.message : "Upload failed.",
                      });
                    } finally {
                      setBusy(null);
                    }
                  }}
                />
              ))}
            </ul>
          )}
          <Button
            variant="outline"
            size="sm"
            className="w-full border-dashed border-neutral-300 dark:border-neutral-600"
            disabled={noColumn || page.past_events.length >= LIMITS.pastEvents}
            onClick={() => {
              setPage({
                past_events: [...page.past_events, emptyPastEvent()],
                // Make sure the page has a Past events block to show them.
                blocks: addBlock(page.blocks, "past"),
              });
              setOpenPast(page.past_events.length);
            }}
          >
            <Plus className="mr-1 size-4" />
            Add past event
          </Button>
          {page.past_events.length > 0 &&
            !page.blocks.some((b) => b.type === "past" && b.visible) && (
              <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">
                The Past events block is hidden or removed, so students
                won&apos;t see these. Add or show it in Layout.
              </p>
            )}
        </Group>

        <Group
          title="Core team"
          hint={`${page.team.length}/${LIMITS.team} · listed by position`}
        >
          {page.team.length > 0 && (
            <ul className="mb-2 flex flex-col gap-1.5">
              {page.team.map((m, i) => (
                <TeamRow
                  key={i}
                  m={m}
                  index={i}
                  open={openTeam === i}
                  disabled={noColumn || busy !== null}
                  busy={busy === `team-${i}`}
                  onToggle={() => setOpenTeam(openTeam === i ? null : i)}
                  onChange={(patch) =>
                    setPage({
                      team: page.team.map((x, j) =>
                        j === i ? { ...x, ...patch } : x
                      ),
                    })
                  }
                  onRemove={() => {
                    setPage({ team: page.team.filter((_, j) => j !== i) });
                    setOpenTeam(null);
                  }}
                  onImage={(f) =>
                    uploadInto(`team-${i}`, f, "team", (url) =>
                      setPage({
                        team: page.team.map((x, j) =>
                          j === i ? { ...x, photo: url } : x
                        ),
                      })
                    )
                  }
                />
              ))}
            </ul>
          )}
          <Button
            variant="outline"
            size="sm"
            className="w-full border-dashed border-neutral-300 dark:border-neutral-600"
            disabled={noColumn || page.team.length >= LIMITS.team}
            onClick={() => {
              setPage({
                team: [
                  ...page.team,
                  {
                    name: "",
                    position: "General Member",
                    department: "",
                    year: "",
                    photo: "",
                  },
                ],
              });
              setOpenTeam(page.team.length);
            }}
          >
            <Plus className="mr-1 size-4" />
            Add team member
          </Button>
          {page.team.some((m) => !m.name.trim()) && (
            <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">
              Members without a name are not saved.
            </p>
          )}
        </Group>

        <Group
          title="Achievements"
          hint={`${page.achievements.length}/${LIMITS.achievements} · awards, wins, milestones`}
        >
          {page.achievements.length > 0 && (
            <ul className="mb-2 flex flex-col gap-1.5">
              {page.achievements.map((a, i) => (
                <AchievementRow
                  key={i}
                  a={a}
                  index={i}
                  open={openWin === i}
                  disabled={noColumn || busy !== null}
                  busy={busy === `win-${i}`}
                  onToggle={() => setOpenWin(openWin === i ? null : i)}
                  onChange={(patch) =>
                    setPage({
                      achievements: page.achievements.map((x, j) =>
                        j === i ? { ...x, ...patch } : x
                      ),
                    })
                  }
                  onMove={(d) => {
                    const l = page.achievements.slice();
                    const j = i + d;
                    if (j < 0 || j >= l.length) return;
                    [l[i], l[j]] = [l[j], l[i]];
                    setPage({ achievements: l });
                    setOpenWin(openWin === i ? j : openWin);
                  }}
                  onRemove={() => {
                    setPage({
                      achievements: page.achievements.filter((_, j) => j !== i),
                    });
                    setOpenWin(null);
                  }}
                  onImage={(f) =>
                    uploadInto(`win-${i}`, f, "achievement", (url) =>
                      setPage({
                        achievements: page.achievements.map((x, j) =>
                          j === i ? { ...x, image: url } : x
                        ),
                      })
                    )
                  }
                />
              ))}
            </ul>
          )}
          <Button
            variant="outline"
            size="sm"
            className="w-full border-dashed border-neutral-300 dark:border-neutral-600"
            disabled={
              noColumn || page.achievements.length >= LIMITS.achievements
            }
            onClick={() => {
              setPage({
                achievements: [
                  {
                    title: "",
                    kind: "award",
                    date: "",
                    description: "",
                    image: "",
                  },
                  ...page.achievements,
                ],
              });
              setOpenWin(0);
            }}
          >
            <Plus className="mr-1 size-4" />
            Add achievement
          </Button>
          {page.achievements.some((a) => !a.title.trim()) && (
            <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">
              Achievements without a title are not saved.
            </p>
          )}
        </Group>

        <Group title="Links">
          {(
            [
              ["website", "Website", "yourclub.in"],
              ["instagram", "Instagram", "instagram.com/yourclub"],
              ["linkedin", "LinkedIn", "linkedin.com/company/yourclub"],
              ["email", "Contact email", "club@mlrit.ac.in"],
            ] as const
          ).map(([k, label, ph]) => (
            <div key={k} className="mb-2">
              <Label htmlFor={`cp-${k}`} className="text-sm">
                {label}
              </Label>
              <Input
                id={`cp-${k}`}
                value={page.links[k]}
                disabled={noColumn}
                onChange={(e) => setLink(k, e.target.value)}
                placeholder={ph}
                className="mt-1 border-neutral-300 dark:border-neutral-600"
              />
            </div>
          ))}
        </Group>

        <Group title="Accent colour">
          <div className="flex flex-wrap gap-2">
            {ACCENTS.map((a) => (
              <button
                key={a.hex}
                type="button"
                disabled={noColumn}
                onClick={() => setPage({ accent: a.hex })}
                aria-label={a.name}
                aria-pressed={page.accent === a.hex}
                title={a.name}
                className={`size-8 rounded-full ring-offset-2 ring-offset-white dark:ring-offset-neutral-900 ${page.accent === a.hex ? "ring-2 ring-black dark:ring-white" : ""}`}
                style={{ background: a.hex }}
              />
            ))}
          </div>
        </Group>

        <Group
          title="Layout"
          hint="Pick blocks and where they go. Empty blocks don't show."
        >
          <ClubBlockBuilder
            blocks={page.blocks}
            onChange={(blocks) => setPage({ blocks })}
            disabled={noColumn || busy === "save"}
            uploadImage={(f) => uploadClubPhoto(clubId, f, "block")}
            openId={openId}
            setOpenId={setOpenId}
          />
        </Group>

        <div
          className={`sticky bottom-4 z-10 flex flex-wrap items-center gap-3 max-md:gap-2 ${dirty ? "max-md:bottom-[calc(var(--nav-h)+8px)] max-md:mr-[68px]" : "max-md:static"} rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white/95 dark:bg-neutral-900/95 p-3 backdrop-blur`}
        >
          <GradientButton onClick={save} disabled={!dirty || busy !== null}>
            {busy === "save" ? "Saving…" : "Save club page"}
          </GradientButton>
          <Button
            variant="outline"
            className="border-neutral-300 dark:border-neutral-600"
            disabled={!dirty || busy !== null}
            onClick={() => {
              setDraft(saved);
              setNote(null);
            }}
          >
            Discard
          </Button>
          <Button
            variant="ghost"
            className="text-neutral-600 dark:text-neutral-400"
            disabled={busy !== null || noColumn}
            onClick={() =>
              setPage({
                accent: defaultClubPage().accent,
                blocks: defaultBlocks(),
              })
            }
          >
            Reset layout
          </Button>
          {note && (
            <p
              role="status"
              className={`w-full text-sm ${note.ok ? "text-emerald-700 dark:text-emerald-400" : "text-red-700 dark:text-red-400"}`}
            >
              {note.text}
            </p>
          )}
          {!note && dirty && (
            <p className="w-full text-xs text-neutral-600 dark:text-neutral-400">
              Unsaved changes
            </p>
          )}
        </div>
      </div>

      {/* ── Full-screen preview (button or Alt+Shift+P) ───────────── */}
      {previewOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Club page preview"
          className="fixed inset-0 z-[200] flex flex-col bg-white/95 dark:bg-neutral-950/95 backdrop-blur"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 dark:border-neutral-800 px-4 py-3">
            <div>
              <p className="text-sm font-semibold">Preview: {club.name}</p>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 max-md:hidden">
                {noColumn
                  ? "This is how students will see your page."
                  : "Hover a block, drag its ⋮⋮ grip to move it, even to the other column."}{" "}
                <Keys mac={isMac} /> or <Kbd>Esc</Kbd> to close.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div
                role="group"
                aria-label="Preview size"
                className="flex rounded-lg border border-neutral-300 dark:border-neutral-700 p-0.5"
              >
                {(
                  [
                    ["laptop", "Laptop", Laptop],
                    ["phone", "Phone", Smartphone],
                  ] as const
                ).map(([id, label, Icon]) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={device === id}
                    onClick={() => setDevice(id)}
                    className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs max-md:min-h-10 ${device === id ? "bg-black/10 dark:bg-white/10 text-black dark:text-white" : "text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white"}`}
                  >
                    <Icon className="size-3.5" aria-hidden />
                    {label}
                  </button>
                ))}
              </div>
              {dirty && (
                <GradientButton onClick={save} disabled={busy !== null}>
                  {busy === "save" ? "Saving…" : "Save"}
                </GradientButton>
              )}
              <Button
                variant="outline"
                className="border-neutral-300 dark:border-neutral-600"
                onClick={() => setPreviewOpen(false)}
                autoFocus
              >
                <X className="mr-1 size-4" aria-hidden />
                Close
              </Button>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-4 md:p-8">
            <div
              className={`mx-auto ${device === "phone" ? "max-w-[400px] rounded-[28px] border-4 border-neutral-300 dark:border-neutral-700 p-3" : "max-w-6xl"}`}
            >
              <ClubPageView
                club={previewClub}
                page={page}
                events={events}
                now={now}
                edit={
                  noColumn || busy === "save"
                    ? undefined
                    : {
                        onMove: (id, area, beforeId) =>
                          setPage({
                            blocks: moveTo(page.blocks, id, area, beforeId),
                          }),
                        onToggle: (id) =>
                          setPage({
                            blocks: updateBlock(page.blocks, id, {
                              visible: !page.blocks.find((b) => b.id === id)
                                ?.visible,
                            }),
                          }),
                        onSwap: (id) => {
                          const b = page.blocks.find((x) => x.id === id);
                          if (b)
                            setPage({
                              blocks: setArea(
                                page.blocks,
                                id,
                                b.area === "main" ? "side" : "main"
                              ),
                            });
                        },
                        onRemove: (id) =>
                          setPage({ blocks: removeBlock(page.blocks, id) }),
                        onEdit: (id) => {
                          // Back to the editor, with that block open.
                          setPreviewOpen(false);
                          setOpenId(id);
                          requestAnimationFrame(() =>
                            document
                              .getElementById(`blk-row-${id}`)
                              ?.scrollIntoView({
                                behavior: "smooth",
                                block: "center",
                              })
                          );
                        },
                      }
                }
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function Group({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-neutral-300 dark:border-neutral-700 p-4">
      <div className="mb-3 flex items-baseline justify-between gap-x-4 gap-y-1 max-sm:flex-col">
        <h3 className="font-semibold">{title}</h3>
        {hint && (
          <span className="text-xs text-neutral-600 dark:text-neutral-400">
            {hint}
          </span>
        )}
      </div>
      {children}
    </section>
  );
}

function PastEventRow({
  ev,
  index,
  count,
  open,
  disabled,
  busy,
  onToggle,
  onChange,
  onMove,
  onRemove,
  onImage,
}: {
  ev: PastEvent;
  index: number;
  count: number;
  open: boolean;
  disabled: boolean;
  busy: boolean;
  onToggle: () => void;
  onChange: (patch: Partial<PastEvent>) => void;
  onMove: (d: -1 | 1) => void;
  onRemove: () => void;
  onImage: (f: File) => void;
}) {
  const id = `past-${index}`;
  return (
    <li className="rounded-md border border-neutral-300 dark:border-neutral-700 text-sm">
      <div className="flex items-center gap-1 py-1 pl-3 pr-1.5">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          className="min-w-0 flex-1 text-left"
        >
          <span className="block truncate font-medium">
            {ev.title || "Untitled event"}
          </span>
          <span className="block text-xs text-neutral-600 dark:text-neutral-400">
            {ev.date || "No date"} · click to {open ? "close" : "edit"}
          </span>
        </button>
        <IconBtn
          label="Move up"
          disabled={disabled || index === 0}
          onClick={() => onMove(-1)}
        >
          <ArrowUp className="size-4" />
        </IconBtn>
        <IconBtn
          label="Remove past event"
          danger
          disabled={disabled}
          onClick={onRemove}
        >
          <Trash2 className="size-4" />
        </IconBtn>
      </div>
      {open && (
        <div className="grid gap-2 border-t border-neutral-300 dark:border-neutral-700 p-3">
          <div>
            <Label
              htmlFor={`${id}-title`}
              className="text-xs text-neutral-600 dark:text-neutral-400"
            >
              Event name *
            </Label>
            <Input
              id={`${id}-title`}
              value={ev.title}
              maxLength={LIMITS.pastTitle}
              onChange={(e) => onChange({ title: e.target.value })}
              placeholder="e.g. Hackathon 2024"
              className="mt-1 h-9 border-neutral-300 dark:border-neutral-600"
            />
          </div>
          <div>
            <Label
              htmlFor={`${id}-date`}
              className="text-xs text-neutral-600 dark:text-neutral-400"
            >
              Month
            </Label>
            <Input
              id={`${id}-date`}
              type="month"
              value={ev.date}
              onChange={(e) => onChange({ date: e.target.value })}
              className="mt-1 h-9 border-neutral-300 dark:border-neutral-600"
            />
          </div>
          <div>
            <Label
              htmlFor={`${id}-desc`}
              className="text-xs text-neutral-600 dark:text-neutral-400"
            >
              What happened
            </Label>
            <Textarea
              id={`${id}-desc`}
              rows={3}
              value={ev.description}
              maxLength={LIMITS.pastDescription}
              onChange={(e) => onChange({ description: e.target.value })}
              placeholder="Who came, what you built, who won…"
              className="mt-1 border-neutral-300 dark:border-neutral-600"
            />
          </div>
          <div>
            <Label
              htmlFor={`${id}-link`}
              className="text-xs text-neutral-600 dark:text-neutral-400"
            >
              Link (photos, post, report)
            </Label>
            <Input
              id={`${id}-link`}
              value={ev.link}
              onChange={(e) => onChange({ link: e.target.value })}
              placeholder="instagram.com/p/…"
              className="mt-1 h-9 border-neutral-300 dark:border-neutral-600"
            />
          </div>
          <div className="flex items-center gap-2">
            {ev.image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={ev.image}
                alt=""
                className="size-14 rounded-md object-cover"
              />
            )}
            <FilePick
              label={ev.image ? "Change photo" : "Add photo"}
              busy={busy}
              disabled={disabled}
              onFiles={([f]) => f && onImage(f)}
            />
            {ev.image && (
              <Button
                variant="ghost"
                size="sm"
                className="text-neutral-600 dark:text-neutral-400"
                onClick={() => onChange({ image: "" })}
              >
                Remove photo
              </Button>
            )}
          </div>
          {count > 1 && index < count - 1 && (
            <Button
              variant="ghost"
              size="sm"
              className="justify-self-start text-neutral-600 dark:text-neutral-400"
              onClick={() => onMove(1)}
            >
              Move down
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

function RowHead({
  title,
  sub,
  open,
  onToggle,
  children,
}: {
  title: string;
  sub: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-1 py-1 pl-3 pr-1.5">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="min-w-0 flex-1 text-left"
      >
        <span className="block truncate font-medium">{title}</span>
        <span className="block text-xs text-neutral-600 dark:text-neutral-400">
          {sub} · click to {open ? "close" : "edit"}
        </span>
      </button>
      {children}
    </div>
  );
}

function PhotoPick({
  url,
  busy,
  disabled,
  round,
  onFile,
  onClear,
}: {
  url: string;
  busy: boolean;
  disabled: boolean;
  round?: boolean;
  onFile: (f: File) => void;
  onClear: () => void;
}) {
  return (
    <div className="flex items-center gap-2">
      {url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt=""
          className={`size-14 object-cover ${round ? "rounded-full" : "rounded-md"}`}
        />
      )}
      <FilePick
        label={url ? "Change photo" : "Add photo"}
        busy={busy}
        disabled={disabled}
        onFiles={([f]) => f && onFile(f)}
      />
      {url && (
        <Button
          variant="ghost"
          size="sm"
          className="text-neutral-600 dark:text-neutral-400"
          onClick={onClear}
        >
          Remove photo
        </Button>
      )}
    </div>
  );
}

function TeamRow({
  m,
  index,
  open,
  disabled,
  busy,
  onToggle,
  onChange,
  onRemove,
  onImage,
}: {
  m: TeamMember;
  index: number;
  open: boolean;
  disabled: boolean;
  busy: boolean;
  onToggle: () => void;
  onChange: (patch: Partial<TeamMember>) => void;
  onRemove: () => void;
  onImage: (f: File) => void;
}) {
  const id = `team-${index}`;
  return (
    <li className="rounded-md border border-neutral-300 dark:border-neutral-700 text-sm">
      <RowHead
        title={m.name || "Unnamed member"}
        sub={m.position}
        open={open}
        onToggle={onToggle}
      >
        <IconBtn
          label="Remove team member"
          danger
          disabled={disabled}
          onClick={onRemove}
        >
          <Trash2 className="size-4" />
        </IconBtn>
      </RowHead>
      {open && (
        <div className="grid gap-2 border-t border-neutral-300 dark:border-neutral-700 p-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Label
              htmlFor={`${id}-name`}
              className="text-xs text-neutral-600 dark:text-neutral-400"
            >
              Name *
            </Label>
            <Input
              id={`${id}-name`}
              value={m.name}
              maxLength={LIMITS.person}
              onChange={(e) => onChange({ name: e.target.value })}
              className="mt-1 h-9 border-neutral-300 dark:border-neutral-600"
            />
          </div>
          <div>
            <Label
              htmlFor={`${id}-pos`}
              className="text-xs text-neutral-600 dark:text-neutral-400"
            >
              Position
            </Label>
            <select
              id={`${id}-pos`}
              value={m.position}
              onChange={(e) =>
                onChange({ position: e.target.value as TeamMember["position"] })
              }
              className={SELECT}
            >
              {TEAM_POSITIONS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label
              htmlFor={`${id}-year`}
              className="text-xs text-neutral-600 dark:text-neutral-400"
            >
              Year
            </Label>
            <Input
              id={`${id}-year`}
              value={m.year}
              maxLength={LIMITS.year}
              onChange={(e) => onChange({ year: e.target.value })}
              placeholder="3rd year"
              className="mt-1 h-9 border-neutral-300 dark:border-neutral-600"
            />
          </div>
          <div className="sm:col-span-2">
            <Label
              htmlFor={`${id}-dept`}
              className="text-xs text-neutral-600 dark:text-neutral-400"
            >
              Department
            </Label>
            <Input
              id={`${id}-dept`}
              value={m.department}
              maxLength={LIMITS.department}
              onChange={(e) => onChange({ department: e.target.value })}
              placeholder="CSE"
              className="mt-1 h-9 border-neutral-300 dark:border-neutral-600"
            />
          </div>
          <div className="sm:col-span-2">
            <PhotoPick
              url={m.photo}
              round
              busy={busy}
              disabled={disabled}
              onFile={onImage}
              onClear={() => onChange({ photo: "" })}
            />
          </div>
        </div>
      )}
    </li>
  );
}

function AchievementRow({
  a,
  index,
  open,
  disabled,
  busy,
  onToggle,
  onChange,
  onMove,
  onRemove,
  onImage,
}: {
  a: Achievement;
  index: number;
  open: boolean;
  disabled: boolean;
  busy: boolean;
  onToggle: () => void;
  onChange: (patch: Partial<Achievement>) => void;
  onMove: (d: -1 | 1) => void;
  onRemove: () => void;
  onImage: (f: File) => void;
}) {
  const id = `win-${index}`;
  const kind = ACHIEVEMENT_KINDS.find((k) => k.value === a.kind)?.label ?? "";
  return (
    <li className="rounded-md border border-neutral-300 dark:border-neutral-700 text-sm">
      <RowHead
        title={a.title || "Untitled achievement"}
        sub={[kind, a.date].filter(Boolean).join(" · ")}
        open={open}
        onToggle={onToggle}
      >
        <IconBtn
          label="Move up"
          disabled={disabled || index === 0}
          onClick={() => onMove(-1)}
        >
          <ArrowUp className="size-4" />
        </IconBtn>
        <IconBtn
          label="Remove achievement"
          danger
          disabled={disabled}
          onClick={onRemove}
        >
          <Trash2 className="size-4" />
        </IconBtn>
      </RowHead>
      {open && (
        <div className="grid gap-2 border-t border-neutral-300 dark:border-neutral-700 p-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Label
              htmlFor={`${id}-title`}
              className="text-xs text-neutral-600 dark:text-neutral-400"
            >
              Title *
            </Label>
            <Input
              id={`${id}-title`}
              value={a.title}
              maxLength={LIMITS.achievementTitle}
              onChange={(e) => onChange({ title: e.target.value })}
              placeholder="e.g. 1st place, Smart India Hackathon 2025"
              className="mt-1 h-9 border-neutral-300 dark:border-neutral-600"
            />
          </div>
          <div>
            <Label
              htmlFor={`${id}-kind`}
              className="text-xs text-neutral-600 dark:text-neutral-400"
            >
              Type
            </Label>
            <select
              id={`${id}-kind`}
              value={a.kind}
              onChange={(e) =>
                onChange({ kind: e.target.value as Achievement["kind"] })
              }
              className={SELECT}
            >
              {ACHIEVEMENT_KINDS.map((k) => (
                <option key={k.value} value={k.value}>
                  {k.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label
              htmlFor={`${id}-date`}
              className="text-xs text-neutral-600 dark:text-neutral-400"
            >
              Month
            </Label>
            <Input
              id={`${id}-date`}
              type="month"
              value={a.date}
              onChange={(e) => onChange({ date: e.target.value })}
              className="mt-1 h-9 border-neutral-300 dark:border-neutral-600"
            />
          </div>
          <div className="sm:col-span-2">
            <Label
              htmlFor={`${id}-desc`}
              className="text-xs text-neutral-600 dark:text-neutral-400"
            >
              Details
            </Label>
            <Textarea
              id={`${id}-desc`}
              rows={3}
              value={a.description}
              maxLength={LIMITS.achievementDescription}
              onChange={(e) => onChange({ description: e.target.value })}
              placeholder="Who took part, what it was for…"
              className="mt-1 border-neutral-300 dark:border-neutral-600"
            />
          </div>
          <div className="sm:col-span-2">
            <PhotoPick
              url={a.image}
              busy={busy}
              disabled={disabled}
              onFile={onImage}
              onClear={() => onChange({ image: "" })}
            />
          </div>
          {index >= 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="justify-self-start text-neutral-600 dark:text-neutral-400"
              onClick={() => onMove(1)}
            >
              Move down
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

/** Tiny two-column sketch of a preset: one bar per block. */
function PresetSketch({
  preset,
  accent,
}: {
  preset: LayoutPreset;
  accent: string;
}) {
  const bar = (key: string, first: boolean) => (
    <span
      key={key}
      className="block h-1.5 rounded-full"
      style={{ background: first ? accent : "rgb(115 115 115 / 0.6)" }}
    />
  );
  return (
    <span
      aria-hidden
      className="grid h-14 grid-cols-[1fr_2fr] gap-1.5 rounded-md bg-neutral-100 dark:bg-neutral-800 p-1.5"
    >
      <span className="flex flex-col gap-1">
        <span className="block h-3 rounded-sm bg-neutral-600" />
        {preset.side.slice(0, 4).map((t) => bar(`s-${t}`, false))}
      </span>
      <span className="flex flex-col gap-1">
        <span className="block h-3 rounded-sm bg-neutral-600" />
        {preset.main.slice(0, 4).map((t, i) => bar(`m-${t}`, i === 0))}
      </span>
    </span>
  );
}

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="rounded border border-neutral-300 dark:border-neutral-600 bg-neutral-100 dark:bg-neutral-800 px-1.5 py-0.5 font-mono text-[11px] text-neutral-800 dark:text-neutral-200">
      {children}
    </kbd>
  );
}

/** The preview shortcut, shown the way this computer's keyboard labels it. */
function Keys({ mac }: { mac: boolean }) {
  return (
    <span className="ml-1 inline-flex items-center gap-0.5">
      {(mac ? ["⌥", "⇧", "P"] : ["Alt", "Shift", "P"]).map((k) => (
        <Kbd key={k}>{k}</Kbd>
      ))}
    </span>
  );
}
