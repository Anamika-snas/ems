"use client";

import { useId } from "react";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import {
  MAX_POSTER_MB,
  POSTER_SLOTS,
  sizeText,
  type PosterShape,
  type PosterSlot,
} from "@/lib/events/posters";

/**
 * The three poster uploads of an event form, each with its exact size, where
 * students see it, and its own error. The parent owns the upload (see
 * lib/events/poster-upload.ts) so the create and edit forms behave the same.
 */
export function PosterSlots({
  banners,
  busy,
  waiting = [],
  disabled,
  problem,
  onPick,
  onRemove,
}: {
  banners: Record<string, string> | null | undefined;
  /** The slot being uploaded or removed right now. */
  busy: PosterShape | null;
  /** Picked, shown from this computer, and uploaded with the next save. */
  waiting?: PosterShape[];
  disabled?: boolean;
  problem: { shape: PosterShape; text: string } | null;
  onPick: (slot: PosterSlot, file: File) => void;
  onRemove: (slot: PosterSlot) => void;
}) {
  const ids = useId();
  return (
    <div>
      <p className="og-sub mb-3 text-xs">
        Give your event up to three posters, one for each place students see it.
        JPG, PNG or WebP, up to {MAX_POSTER_MB} MB each. Start with the card
        poster: the other two are optional and fall back to it.
      </p>
      <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-3">
        {POSTER_SLOTS.map((slot) => {
          const url = banners?.[slot.shape];
          const inputId = `${ids}-${slot.file}`;
          const errId = `${inputId}-err`;
          const err = problem?.shape === slot.shape ? problem.text : null;
          const working = busy === slot.shape;
          return (
            <div key={slot.shape} className="min-w-0">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-sm font-semibold">{slot.title}</p>
                <span className="og-sub shrink-0 text-xs">
                  {slot.ratioLabel}
                </span>
              </div>
              <label
                htmlFor={inputId}
                className="og-slot mt-2"
                style={{ aspectRatio: slot.width / slot.height }}
              >
                {url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={url} alt={`${slot.title} preview`} />
                )}
                <span
                  className={`relative z-[1] flex flex-col items-center gap-1 rounded-lg px-2 py-1 text-center text-[11px] font-medium ${
                    url ? "bg-black/55 text-white" : ""
                  }`}
                >
                  {working ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden />
                  ) : (
                    <ImagePlus className="size-4" aria-hidden />
                  )}
                  {url ? "Replace" : "Upload"}
                </span>
                <input
                  id={inputId}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={disabled || !!busy}
                  aria-label={`Upload ${slot.title}, ${sizeText(slot)}`}
                  aria-describedby={err ? errId : undefined}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f) onPick(slot, f);
                  }}
                />
              </label>
              <p className="mt-2 text-xs font-medium">
                {sizeText(slot)}
                <span className="og-sub font-normal">
                  {" "}
                  · at least {slot.minWidth} px wide
                </span>
              </p>
              <p className="og-sub mt-1 text-xs">Shows on: {slot.usedOn}</p>
              {url && (
                <button
                  type="button"
                  className="og-link mt-1 inline-flex items-center gap-1 text-xs"
                  disabled={disabled || !!busy}
                  onClick={() => onRemove(slot)}
                >
                  <Trash2 className="size-3.5" aria-hidden />
                  Remove
                </button>
              )}
              {waiting.includes(slot.shape) && !working && !err && (
                <p role="status" className="og-sub mt-1 text-xs">
                  Not uploaded yet. It uploads when you save the draft, which
                  needs a name and a start date.
                </p>
              )}
              {err && (
                <p
                  id={errId}
                  role="alert"
                  className="og-note og-note--err mt-2 text-xs"
                >
                  {err}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
