"use client";

import type React from "react";
import { useId, useState } from "react";
import { AlertCircle, CheckCircle2, ImagePlus, Loader2 } from "lucide-react";
import logger from "@/lib/logger";
import { db } from "@/lib/data/client";
import FormsTab from "@/components/event-info/forms-tab";
import CouponsTab from "@/components/event-info/coupons-tab";
import TicketsTab from "@/components/event-info/tickets-tab";
import { useEventInfoData } from "@/components/event-info/useEventInfoData";
import type { Event as InfoEvent } from "@/components/event-info/types";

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
};

type Tab = "basic" | "about" | "tickets" | "coupons" | "forms";
const TABS: { id: Tab; label: string }[] = [
  { id: "basic", label: "Basic info" },
  { id: "about", label: "About" },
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
const CURRENCIES = ["INR", "USD", "EUR", "GBP", "AED"];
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
  currency: e.currency ?? "INR",
  venue: e.venue ?? "",
  country: e.country ?? "",
  city: e.city ?? "",
  additional_details: e.additional_details ?? "",
  description: e.description ?? "",
  keywords: e.keywords ?? "",
  website: e.website ?? "",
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
  const info = useEventInfoData(event, onSaved);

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
    setErrors(e);
    return e;
  };

  const save = async () => {
    setNote(null);
    const found = validate();
    if (Object.keys(found).length) {
      setNote({ kind: "err", text: "Fix the highlighted fields first." });
      // Jump to the tab that holds the first problem.
      setTab(found.name || found.start || found.end ? "basic" : "about");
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
    try {
      let { error } = await db
        .from("events")
        .update({ ...core, ...extras })
        .eq("id", event.id);
      let partial = false;
      // 42703 / PGRST204: a column from the extras migration is missing.
      if (error && (error.code === "42703" || error.code === "PGRST204")) {
        partial = true;
        ({ error } = await db
          .from("events")
          .update(core)
          .eq("id", event.id));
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
              text: `Saved. ${EXTRA_KEYS.length} newer fields (short name, URL, time zone, mode, currency, keywords, website) need the latest database migration before they can be stored.`,
            }
          : { kind: "ok", text: "Changes saved." }
      );
      onSaved();
    } finally {
      setSaving(false);
    }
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
  const text = (
    k: keyof Form,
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
  const select = (k: keyof Form, opts: { v: string; l: string }[]) => (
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

  const editable = tab === "basic" || tab === "about";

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
              "currency",
              "Currency",
              select(
                "currency",
                CURRENCIES.map((c) => ({ v: c, l: c }))
              )
            )}
            {field(
              "venue",
              "Venue",
              text("venue", { placeholder: "Main auditorium, Block A" }),
              "md:col-span-2"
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
              disabled={saving}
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
