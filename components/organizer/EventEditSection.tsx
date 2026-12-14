"use client";

import type React from "react";
import { useEffect, useId, useState } from "react";
import { AlertCircle, CheckCircle2, ImagePlus, Loader2 } from "lucide-react";
import logger from "@/lib/logger";
import { db } from "@/lib/data/client";
import FormsTab from "@/components/event-info/forms-tab";
import CouponsTab from "@/components/event-info/coupons-tab";
import TicketsTab from "@/components/event-info/tickets-tab";
import { useEventInfoData } from "@/components/event-info/useEventInfoData";
import type { Event as InfoEvent } from "@/components/event-info/types";
import { supabase } from "@/lib/supabase/browserClient";
import { useCategories } from "@/components/events/useCategories";
import { BRANCH_OPTIONS } from "@/lib/college/roll";
import {
  CUSTOM_KEY,
  customColorsOf,
  resolveSky,
  skyThemeOf,
  withSkyTheme,
} from "@/lib/events/sky-themes";
import { SkyPreview } from "@/components/organizer/SkyPreview";
import { SkyThemePicker } from "@/components/organizer/SkyThemePicker";
import { bannerFor } from "@/components/student/Poster";

export type WorkspaceEvent = InfoEvent & {
  description?: string | null;
  hosted?: string;
  club_id: string;
  short_name?: string | null;
  slug?: string | null;
  timezone?: string | null;
  event_mode?: string | null;
  currency?: string | null;
  keywords?: string | null;
  website?: string | null;
  // Lifecycle migration (20261208010000_event_lifecycle.sql)
  status?: string | null;
  category?: string | null;
  organising_department_id?: string | null;
  target_department_ids?: string[] | null;
  eligible_years?: number[] | null;
  eligible_branches?: string[] | null;
  registration_opens_at?: string | null;
  registration_closes_at?: string | null;
  meeting_link?: string | null;
  participation?: string | null;
  team_min?: number | null;
  team_max?: number | null;
  max_participants?: number | null;
  registration_fee?: number | null;
  rules?: string | null;
  prizes?: string | null;
  contact_name?: string | null;
  contact_email?: string | null;
  contact_phone?: string | null;
  review_feedback?: string | null;
  results_status?: string | null;
  archived_at?: string | null;
  submitted_at?: string | null;
  publish_at?: string | null;
  /** The club's colour pick is in `theme_colors.sky` (lib/events/sky-themes). */
  theme_colors?: Record<string, string> | null;
};

type Department = { id: string; code: string; name: string };

type Tab = "basic" | "about" | "details" | "tickets" | "coupons" | "forms";
const TABS: { id: Tab; label: string }[] = [
  { id: "basic", label: "Basic info" },
  { id: "about", label: "About" },
  { id: "details", label: "Eligibility & rules" },
  { id: "tickets", label: "Tickets" },
  { id: "coupons", label: "Coupons" },
  { id: "forms", label: "Forms" },
];

const TIMEZONES = [
  "Asia/Kolkata",
  "Asia/Dubai",
  "Asia/Singapore",
  "Europe/London",
  "America/New_York",
  "UTC",
];
const MODES = [
  { v: "in_person", l: "In-person" },
  { v: "online", l: "Online" },
  { v: "hybrid", l: "Hybrid" },
];

// Columns added by 20261127000000_event_details_extras.sql. If that
// migration hasn't run yet, saving falls back to the original columns.
const EXTRA_KEYS = [
  "short_name",
  "slug",
  "timezone",
  "event_mode",
  "currency",
  "keywords",
  "website",
] as const;

const BANNER_SLOTS = [
  { key: "banner_16x9", json: "16:9", label: "Wide 16:9", ratio: "16/9" },
  { key: "banner_1x1", json: "1x1", label: "Square 1:1", ratio: "1/1" },
  { key: "banner_21x9", json: "21:9", label: "Cinema 21:9", ratio: "21/9" },
] as const;
const MAX_BANNER_MB = 5;

/** ISO → value for <input type="datetime-local"> in the viewer's time. */
function toLocalInput(iso: string | null | undefined) {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const slugify = (s: string) =>
  s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

type Form = {
  name: string;
  short_name: string;
  slug: string;
  start: string;
  end: string;
  timezone: string;
  event_type: "free" | "paid";
  event_mode: string;
  currency: string;
  venue: string;
  country: string;
  city: string;
  additional_details: string;
  description: string;
  keywords: string;
  website: string;
  category: string;
  organising_department_id: string;
  meeting_link: string;
  participation: "individual" | "team" | "both";
  team_min: string;
  team_max: string;
  max_participants: string;
  registration_fee: string;
  reg_opens: string;
  reg_closes: string;
  eligible_years: number[];
  eligible_branches: string[];
  target_department_ids: string[];
  rules: string;
  prizes: string;
  contact_name: string;
  contact_email: string;
  contact_phone: string;
};

/** Saved by the lifecycle migration; skipped with a note if it hasn't run. */
const DETAIL_KEYS = [
  "category",
  "organising_department_id",
  "meeting_link",
  "participation",
  "team_min",
  "team_max",
  "max_participants",
  "registration_fee",
  "registration_opens_at",
  "registration_closes_at",
  "eligible_years",
  "eligible_branches",
  "target_department_ids",
  "rules",
  "prizes",
  "contact_name",
  "contact_email",
  "contact_phone",
] as const;

const numText = (n: number | null | undefined) =>
  n === null || n === undefined ? "" : String(n);
const toInt = (s: string) => {
  const n = parseInt(s, 10);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

const fromEvent = (e: WorkspaceEvent): Form => ({
  name: e.name ?? "",
  short_name: e.short_name ?? "",
  slug: e.slug ?? "",
  start: toLocalInput(e.start_datetime),
  end: toLocalInput(e.end_datetime),
  timezone: e.timezone ?? "Asia/Kolkata",
  event_type: e.event_type === "paid" ? "paid" : "free",
  event_mode: e.event_mode ?? "in_person",
  // The platform runs in Indian Rupees only.
  currency: "INR",
  venue: e.venue ?? "",
  country: e.country ?? "",
  city: e.city ?? "",
  additional_details: e.additional_details ?? "",
  description: e.description ?? "",
  keywords: e.keywords ?? "",
  website: e.website ?? "",
  category: e.category ?? "",
  organising_department_id: e.organising_department_id ?? "",
  meeting_link: e.meeting_link ?? "",
  participation:
    e.participation === "team" || e.participation === "both"
      ? e.participation
      : "individual",
  team_min: numText(e.team_min),
  team_max: numText(e.team_max),
  max_participants: numText(e.max_participants),
  registration_fee: e.registration_fee ? String(e.registration_fee) : "",
  reg_opens: toLocalInput(e.registration_opens_at),
  reg_closes: toLocalInput(e.registration_closes_at),
  eligible_years: e.eligible_years ?? [],
  eligible_branches: e.eligible_branches ?? [],
  target_department_ids: e.target_department_ids ?? [],
  rules: e.rules ?? "",
  prizes: e.prizes ?? "",
  contact_name: e.contact_name ?? "",
  contact_email: e.contact_email ?? "",
  contact_phone: e.contact_phone ?? "",
});

type Note = { kind: "ok" | "err" | "info"; text: string } | null;

export function EventEditSection({
  event,
  onSaved,
}: {
  event: WorkspaceEvent;
  onSaved: () => void;
}) {
  const ids = useId();
  const [tab, setTab] = useState<Tab>("basic");
  const [form, setForm] = useState<Form>(() => fromEvent(event));
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState<Note>(null);
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});
  const [banners, setBanners] = useState<Record<string, string>>(
    event.banners ?? {}
  );
  const [uploading, setUploading] = useState<string | null>(null);
  // Colour theme for the event page: saved the moment it is picked.
  const [themeColors, setThemeColors] = useState<Record<string, string> | null>(
    event.theme_colors ?? null
  );
  const [savingSky, setSavingSky] = useState(false);
  // The club's own three colours: they follow the colour field while it is
  // dragged (so the preview does too), and are saved once the choice is made.
  const [customColors, setCustomColors] = useState<string[]>(() =>
    customColorsOf(event.theme_colors)
  );
  const info = useEventInfoData(event, onSaved);
  const [departments, setDepartments] = useState<Department[]>([]);
  const categories = useCategories();
  // While the admin reviews the event, the club can't change it.
  const locked = event.status === "under_review";

  useEffect(() => {
    supabase
      .from("departments")
      .select("id, code, name")
      .order("code")
      .then(({ data }) => setDepartments((data as Department[]) ?? []));
  }, []);

  // Keyed by event id in the workspace: a different event gets a fresh
  // form; after a save the form already holds what was stored.

  const set =
    <K extends keyof Form>(k: K) =>
    (v: Form[K]) => {
      setForm((f) => ({ ...f, [k]: v }));
      if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
    };

  const validate = () => {
    const e: Partial<Record<keyof Form, string>> = {};
    if (!form.name.trim()) e.name = "Give the event a name.";
    if (!form.start) e.start = "Pick a start time.";
    if (form.start && form.end && new Date(form.end) < new Date(form.start))
      e.end = "End must be after the start.";
    if (form.website && !/^https?:\/\/\S+\.\S+/.test(form.website.trim()))
      e.website = "Use a full link, like https://club.example.com";
    if (
      form.meeting_link &&
      !/^https?:\/\/\S+\.\S+/.test(form.meeting_link.trim())
    )
      e.meeting_link = "Use a full link, like https://meet.google.com/…";
    if (
      form.contact_email &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.contact_email.trim())
    )
      e.contact_email = "Enter a valid email.";
    if (form.reg_opens && form.reg_closes && form.reg_closes < form.reg_opens)
      e.reg_closes = "Registration must close after it opens.";
    if (form.participation !== "individual") {
      const lo = toInt(form.team_min);
      const hi = toInt(form.team_max);
      if (!lo || !hi) e.team_max = "Set the min and max team size.";
      else if (hi < lo) e.team_max = "Max must be at least the min.";
    }
    setErrors(e);
    return e;
  };

  const save = async () => {
    setNote(null);
    const found = validate();
    if (Object.keys(found).length) {
      setNote({ kind: "err", text: "Fix the highlighted fields first." });
      // Jump to the tab that holds the first problem.
      setTab(
        found.name || found.start || found.end || found.meeting_link
          ? "basic"
          : found.website
            ? "about"
            : "details"
      );
      return;
    }
    setSaving(true);
    const core = {
      name: form.name.trim(),
      start_datetime: new Date(form.start).toISOString(),
      end_datetime: form.end
        ? new Date(form.end).toISOString()
        : new Date(form.start).toISOString(),
      event_type: form.event_type,
      venue: form.venue.trim() || null,
      city: form.city.trim() || null,
      country: form.country.trim() || null,
      additional_details: form.additional_details.trim() || null,
      description: form.description.trim() || null,
      updated_at: new Date().toISOString(),
    };
    const extras = {
      short_name: form.short_name.trim() || null,
      slug: slugify(form.slug) || null,
      timezone: form.timezone,
      event_mode: form.event_mode,
      currency: form.currency,
      keywords: form.keywords.trim() || null,
      website: form.website.trim() || null,
    };
    const details = {
      category: form.category || null,
      organising_department_id: form.organising_department_id || null,
      meeting_link: form.meeting_link.trim() || null,
      participation: form.participation,
      team_min:
        form.participation !== "individual" ? toInt(form.team_min) : null,
      team_max:
        form.participation !== "individual" ? toInt(form.team_max) : null,
      max_participants: toInt(form.max_participants) || null,
      registration_fee: Number(form.registration_fee) || 0,
      registration_opens_at: form.reg_opens
        ? new Date(form.reg_opens).toISOString()
        : null,
      registration_closes_at: form.reg_closes
        ? new Date(form.reg_closes).toISOString()
        : null,
      eligible_years: form.eligible_years,
      eligible_branches: form.eligible_branches,
      target_department_ids: form.target_department_ids,
      rules: form.rules.trim() || null,
      prizes: form.prizes.trim() || null,
      contact_name: form.contact_name.trim() || null,
      contact_email: form.contact_email.trim() || null,
      contact_phone: form.contact_phone.trim() || null,
    };
    try {
      let { error } = await db
        .from("events")
        .update({ ...core, ...extras, ...details })
        .eq("id", event.id);
      let partial = false;
      // 42703 / PGRST204: a column from the extras migration is missing.
      if (error && (error.code === "42703" || error.code === "PGRST204")) {
        partial = true;
        ({ error } = await db.from("events").update(core).eq("id", event.id));
      }
      if (error?.code === "23505") {
        setErrors((e) => ({ ...e, slug: "That URL is taken. Try another." }));
        setTab("basic");
        setNote({ kind: "err", text: "That event URL is already in use." });
        return;
      }
      if (error) {
        logger.error("[event-edit] save failed:", error.message);
        setNote({ kind: "err", text: "Couldn't save. Try again in a moment." });
        return;
      }
      setNote(
        partial
          ? {
              kind: "info",
              text: `Saved the main details. ${EXTRA_KEYS.length + DETAIL_KEYS.length} newer fields (category, department, eligibility, rules…) need the latest database migration before they can be stored.`,
            }
          : { kind: "ok", text: "Changes saved." }
      );
      onSaved();
    } finally {
      setSaving(false);
    }
  };

  const pickSky = async (key: string | null, colors = customColors) => {
    const next = withSkyTheme(themeColors, key, colors);
    const before = themeColors;
    setThemeColors(next);
    setSavingSky(true);
    const { error } = await db
      .from("events")
      .update({ theme_colors: next })
      .eq("id", event.id);
    setSavingSky(false);
    if (error) {
      logger.error("[event-edit] colour theme save failed:", error.message);
      setThemeColors(before);
      setNote({ kind: "err", text: "Couldn't save the page colours." });
      return;
    }
    setNote({ kind: "ok", text: "Page colours updated." });
    // The workspace keeps its own copy of the event: refresh it, so coming
    // back to this section later does not show the old pick.
    onSaved();
  };

  const uploadBanner = async (
    slot: (typeof BANNER_SLOTS)[number],
    file: File
  ) => {
    setNote(null);
    if (!file.type.startsWith("image/")) {
      setNote({ kind: "err", text: "Banners must be images." });
      return;
    }
    if (file.size > MAX_BANNER_MB * 1024 * 1024) {
      setNote({
        kind: "err",
        text: `Banners can be up to ${MAX_BANNER_MB} MB.`,
      });
      return;
    }
    setUploading(slot.key);
    try {
      const ext = file.name.split(".").pop()?.toLowerCase() || "png";
      const fd = new FormData();
      fd.append("bucket", "event-assets");
      // Uploads never overwrite (upsert is off), so each upload gets a new name.
      fd.append("path", `${event.id}/banners/${slot.key}-${Date.now()}.${ext}`);
      fd.append("file", file);
      const res = await fetch("/api/storage/upload", {
        method: "POST",
        body: fd,
      });
      const j = await res.json().catch(() => ({}));
      // API success bodies are { data: { path, publicUrl } }.
      const publicUrl: string | undefined = j?.data?.publicUrl;
      if (!res.ok || !publicUrl) {
        setNote({ kind: "err", text: j?.error || "Upload failed." });
        return;
      }
      const next = { ...banners, [slot.json]: publicUrl };
      const { error } = await db
        .from("events")
        .update({ banners: next })
        .eq("id", event.id);
      if (error) {
        logger.error("[event-edit] banners save failed:", error.message);
        setNote({
          kind: "err",
          text: "Uploaded, but couldn't attach it to the event.",
        });
        return;
      }
      setBanners(next);
      setNote({ kind: "ok", text: `${slot.label} banner updated.` });
    } finally {
      setUploading(null);
    }
  };

  const fid = (k: string) => `${ids}-${k}`;
  const field = (
    k: keyof Form,
    label: string,
    input: React.ReactNode,
    className = ""
  ) => (
    <div className={className}>
      <label htmlFor={fid(k)} className="og-label">
        {label}
      </label>
      {input}
      {errors[k] && (
        <p
          id={`${fid(k)}-err`}
          className="mt-1.5 flex items-center gap-1 text-xs text-[var(--og-bad-text)]"
        >
          <AlertCircle className="size-3" aria-hidden /> {errors[k]}
        </p>
      )}
    </div>
  );
  type TextKey = {
    [K in keyof Form]: Form[K] extends string ? K : never;
  }[keyof Form];
  const text = (
    k: TextKey,
    props: React.InputHTMLAttributes<HTMLInputElement> = {}
  ) => (
    <input
      id={fid(k)}
      className="og-input"
      value={form[k]}
      onChange={(e) => set(k)(e.target.value as never)}
      aria-invalid={!!errors[k]}
      aria-describedby={errors[k] ? `${fid(k)}-err` : undefined}
      {...props}
    />
  );
  const select = (k: TextKey, opts: { v: string; l: string }[]) => (
    <select
      id={fid(k)}
      className="og-input"
      value={form[k]}
      onChange={(e) => set(k)(e.target.value as never)}
    >
      {opts.map((o) => (
        <option key={o.v} value={o.v}>
          {o.l}
        </option>
      ))}
    </select>
  );

  const editable = tab === "basic" || tab === "about" || tab === "details";

  /** Checkbox group for a list field. */
  const checks = <T extends string | number>(
    k: "eligible_years" | "eligible_branches" | "target_department_ids",
    options: { v: T; l: string }[]
  ) => (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => {
        const list = form[k] as T[];
        const on = list.includes(o.v);
        return (
          <label
            key={String(o.v)}
            className={`og-chip cursor-pointer ${on ? "og-chip--on" : ""}`}
          >
            <input
              type="checkbox"
              className="sr-only"
              checked={on}
              onChange={() =>
                set(k)(
                  (on ? list.filter((x) => x !== o.v) : [...list, o.v]) as never
                )
              }
            />
            {o.l}
          </label>
        );
      })}
    </div>
  );

  return (
    <div className="og-glass og-rise overflow-hidden">
      <div role="tablist" aria-label="Event settings" className="og-tabs">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            id={`${ids}-tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`${ids}-panel`}
            type="button"
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div
        id={`${ids}-panel`}
        role="tabpanel"
        aria-labelledby={`${ids}-tab-${tab}`}
        className="p-4 sm:p-7"
      >
        {tab === "basic" && (
          <div className="grid gap-x-8 gap-y-6 md:grid-cols-2">
            {field(
              "name",
              "Event name",
              text("name", { placeholder: "Equinox: E-Summit" })
            )}
            {field(
              "short_name",
              "Event short name",
              text("short_name", { placeholder: "Equinox", maxLength: 24 })
            )}
            {field(
              "slug",
              "Event URL",
              <div className="flex items-stretch overflow-hidden rounded-[10px] border border-[var(--og-line-strong)] focus-within:border-[var(--og-violet-2)] focus-within:shadow-[0_0_0_4px_rgba(139,92,246,0.2)]">
                <span className="flex items-center bg-[var(--og-line)] px-3 text-xs text-[var(--og-dim)]">
                  /e/
                </span>
                <input
                  id={fid("slug")}
                  className="og-input !rounded-none !border-0 !shadow-none"
                  value={form.slug}
                  onChange={(e) => set("slug")(e.target.value)}
                  onBlur={() => set("slug")(slugify(form.slug))}
                  placeholder={slugify(form.name) || "equinox-2026"}
                />
              </div>,
              "md:col-span-1"
            )}
            {field(
              "category",
              "Category",
              select("category", [
                { v: "", l: "Pick a category" },
                ...categories.map((c) => ({ v: c.value, l: c.label })),
              ])
            )}
            {field(
              "organising_department_id",
              "Organising department",
              select("organising_department_id", [
                { v: "", l: "Pick a department" },
                ...departments.map((d) => ({
                  v: d.id,
                  l: `${d.code} — ${d.name}`,
                })),
              ])
            )}
            <div className="hidden md:block" />
            {field(
              "start",
              "Start date & time",
              text("start", { type: "datetime-local" })
            )}
            {field(
              "end",
              "End date & time",
              text("end", { type: "datetime-local", min: form.start })
            )}
            {field(
              "timezone",
              "Time zone",
              select(
                "timezone",
                TIMEZONES.map((z) => ({ v: z, l: z.replace("_", " ") }))
              )
            )}
            <div>
              <span className="og-label" id={fid("type")}>
                Event type
              </span>
              <div
                className="og-switch"
                role="group"
                aria-labelledby={fid("type")}
              >
                {(["free", "paid"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={form.event_type === t}
                    onClick={() => set("event_type")(t)}
                  >
                    {t === "free" ? "Free" : "Paid"}
                  </button>
                ))}
              </div>
            </div>
            {field("event_mode", "Event mode", select("event_mode", MODES))}
            {field(
              "venue",
              "Venue",
              text("venue", { placeholder: "Main auditorium, Block A" }),
              form.event_mode === "in_person" ? "md:col-span-2" : ""
            )}
            {form.event_mode !== "in_person" &&
              field(
                "meeting_link",
                "Online meeting link",
                text("meeting_link", {
                  type: "url",
                  placeholder: "https://meet.google.com/…",
                })
              )}
            {field(
              "country",
              "Country",
              text("country", { placeholder: "India" })
            )}
            {field("city", "City", text("city", { placeholder: "Hyderabad" }))}
            {field(
              "additional_details",
              "Additional venue details",
              <textarea
                id={fid("additional_details")}
                className="og-input"
                value={form.additional_details}
                onChange={(e) => set("additional_details")(e.target.value)}
                placeholder="Gate to use, parking, landmarks…"
              />,
              "md:col-span-2"
            )}
            <div className="md:col-span-2">
              <p className="og-label">Event banners</p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {BANNER_SLOTS.map((slot) => {
                  const url = banners[slot.json];
                  return (
                    <label
                      key={slot.key}
                      className="og-slot"
                      style={{ aspectRatio: slot.ratio, maxHeight: 150 }}
                    >
                      {url && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={url} alt={`${slot.label} banner`} />
                      )}
                      <span
                        className={`relative z-[1] flex flex-col items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium ${
                          url ? "bg-black/55 text-white" : ""
                        }`}
                      >
                        {uploading === slot.key ? (
                          <Loader2
                            className="size-4 animate-spin"
                            aria-hidden
                          />
                        ) : (
                          <ImagePlus className="size-4" aria-hidden />
                        )}
                        {url ? `Replace ${slot.label}` : slot.label}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={!!uploading}
                        aria-label={`Upload ${slot.label} banner`}
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          e.currentTarget.value = "";
                          if (f) uploadBanner(slot, f);
                        }}
                      />
                    </label>
                  );
                })}
              </div>
            </div>
            <div className="md:col-span-2">
              <p className="og-label">Event page colours</p>
              <SkyThemePicker
                value={skyThemeOf(themeColors)?.key ?? null}
                disabled={locked || savingSky}
                customColors={customColors}
                posterUrl={bannerFor({ banners }, "16:9")}
                onChange={(key) => void pickSky(key)}
                onCustomColors={setCustomColors}
                onCustomCommit={(colors) => {
                  setCustomColors(colors);
                  void pickSky(CUSTOM_KEY, colors);
                }}
              />
              <p className="og-sub mt-2 text-xs">
                Students see these colours behind your event when they open it.
                &ldquo;From poster&rdquo; uses the colours of your poster.
              </p>
              <SkyPreview
                theme={resolveSky(
                  skyThemeOf(themeColors)?.key ?? null,
                  customColors
                )}
                posterUrl={bannerFor({ banners }, "16:9")}
                seed={event.id}
              />
            </div>
          </div>
        )}

        {tab === "about" && (
          <div className="grid gap-x-8 gap-y-6 md:grid-cols-2">
            {field(
              "description",
              "Description",
              <textarea
                id={fid("description")}
                className="og-input !min-h-[200px]"
                value={form.description}
                onChange={(e) => set("description")(e.target.value)}
                placeholder="What is it, who is it for, why come?"
              />,
              "md:col-span-2"
            )}
            {field(
              "keywords",
              "Keywords",
              <textarea
                id={fid("keywords")}
                className="og-input !min-h-[88px]"
                value={form.keywords}
                onChange={(e) => set("keywords")(e.target.value)}
                placeholder="startup, pitch, hackathon"
              />
            )}
            {field(
              "website",
              "Event website",
              text("website", { type: "url", placeholder: "https://" })
            )}
          </div>
        )}

        {tab === "details" && (
          <div className="grid gap-x-8 gap-y-6 md:grid-cols-2">
            <div>
              <span className="og-label" id={fid("participation")}>
                Registration
              </span>
              <div
                className="og-switch"
                role="group"
                aria-labelledby={fid("participation")}
              >
                {(["individual", "team", "both"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={form.participation === t}
                    onClick={() => set("participation")(t)}
                  >
                    {t === "individual"
                      ? "Individual"
                      : t === "team"
                        ? "Team"
                        : "Both"}
                  </button>
                ))}
              </div>
            </div>
            {form.participation !== "individual" ? (
              <div className="grid grid-cols-2 gap-3">
                {field(
                  "team_min",
                  "Min team size",
                  text("team_min", { type: "number", min: 1, max: 20 })
                )}
                {field(
                  "team_max",
                  "Max team size",
                  text("team_max", { type: "number", min: 1, max: 20 })
                )}
              </div>
            ) : (
              <div className="hidden md:block" />
            )}
            {field(
              "max_participants",
              form.participation === "team"
                ? "Max teams (empty = no limit)"
                : "Max participants (empty = no limit)",
              text("max_participants", { type: "number", min: 1 })
            )}
            {field(
              "registration_fee",
              "Registration fee (₹, 0 = free)",
              text("registration_fee", { type: "number", min: 0, step: 1 })
            )}
            {field(
              "reg_opens",
              "Registration opens (empty = when it goes public)",
              text("reg_opens", { type: "datetime-local" })
            )}
            {field(
              "reg_closes",
              "Registration closes (empty = when it starts)",
              text("reg_closes", {
                type: "datetime-local",
                min: form.reg_opens,
              })
            )}
            <div className="md:col-span-2">
              <p className="og-label">Eligible years (none = all years)</p>
              {checks(
                "eligible_years",
                [1, 2, 3, 4].map((y) => ({ v: y, l: `Year ${y}` }))
              )}
            </div>
            <div className="md:col-span-2">
              <p className="og-label">
                Eligible branches (none = all branches)
              </p>
              {checks(
                "eligible_branches",
                BRANCH_OPTIONS.map((b) => ({ v: b, l: b }))
              )}
            </div>
            <div className="md:col-span-2">
              <p className="og-label">
                Target departments (who it is for; shown to students)
              </p>
              {checks(
                "target_department_ids",
                departments.map((d) => ({ v: d.id, l: d.code }))
              )}
            </div>
            {field(
              "rules",
              "Rules and guidelines",
              <textarea
                id={fid("rules")}
                className="og-input !min-h-[140px]"
                value={form.rules}
                onChange={(e) => set("rules")(e.target.value)}
                placeholder="One rule per line"
              />,
              "md:col-span-2"
            )}
            {field(
              "prizes",
              "Prizes and rewards",
              <textarea
                id={fid("prizes")}
                className="og-input !min-h-[100px]"
                value={form.prizes}
                onChange={(e) => set("prizes")(e.target.value)}
                placeholder="1st: ₹10,000 · 2nd: ₹5,000 · Certificates for all"
              />,
              "md:col-span-2"
            )}
            {field("contact_name", "Contact person", text("contact_name"))}
            {field(
              "contact_email",
              "Contact email",
              text("contact_email", { type: "email" })
            )}
            {field(
              "contact_phone",
              "Contact phone",
              text("contact_phone", { type: "tel" })
            )}
          </div>
        )}

        {tab === "tickets" && (
          <TicketsTab
            tickets={info.tickets}
            newTicket={info.newTicket}
            setNewTicket={info.setNewTicket}
            addTicket={info.addTicket}
            removeTicket={info.removeTicket}
            addInclusion={info.addInclusion}
            updateInclusion={info.updateInclusion}
            removeInclusion={info.removeInclusion}
          />
        )}
        {tab === "coupons" && (
          <CouponsTab
            coupons={info.coupons}
            newCoupon={info.newCoupon}
            setNewCoupon={info.setNewCoupon}
            addCoupon={info.addCoupon}
            toggleCoupon={info.toggleCoupon}
            removeCoupon={info.removeCoupon}
          />
        )}
        {tab === "forms" && (
          <FormsTab
            formFields={info.formFields}
            newField={info.newField}
            setNewField={info.setNewField}
            addFormField={info.addFormField}
            removeFormField={info.removeFormField}
          />
        )}

        {note && (
          <p
            role={note.kind === "err" ? "alert" : "status"}
            className={`og-note og-note--${note.kind} mt-6`}
          >
            {note.kind === "ok" ? (
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
            ) : (
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
            )}
            {note.text}
          </p>
        )}

        {editable && (
          <div className="mt-7 flex justify-end gap-3 border-t border-[var(--og-line)] pt-5">
            <button
              type="button"
              className="og-ghost"
              onClick={() => {
                setForm(fromEvent(event));
                setErrors({});
                setNote(null);
              }}
              disabled={saving}
            >
              Reset
            </button>
            <button
              type="button"
              className="og-btn"
              onClick={save}
              disabled={saving || locked}
              title={locked ? "The admin is reviewing this event" : undefined}
            >
              {saving && (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              )}
              {saving ? "Saving…" : "Save changes"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
