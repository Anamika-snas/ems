"use client";

import { useRef, useState } from "react";
import { send, useApi } from "@/components/admin/kit";
import { INTERESTS } from "@/lib/student/schemas";
import { useHashTarget } from "./useHashTarget";

/** Change or remove the student's own photo. */
export function PhotoButtons({
  hasPhoto,
  onChange,
}: {
  hasPhoto: boolean;
  onChange: (url: string | null) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (init: RequestInit) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/me/photo", init);
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error ?? "Could not save the photo.");
      onChange(body.data.avatar_url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the photo.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <div className="mt-4 flex flex-col items-center gap-2">
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        aria-label="Choose a profile photo"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const body = new FormData();
          body.append("file", file);
          void save({ method: "POST", body });
        }}
      />
      <div className="flex gap-2">
        <button
          type="button"
          className="og-ghost h-8 text-xs"
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          {busy ? "Saving…" : hasPhoto ? "Change photo" : "Add a photo"}
        </button>
        {hasPhoto && (
          <button
            type="button"
            className="og-ghost h-8 text-xs"
            disabled={busy}
            onClick={() => save({ method: "DELETE" })}
          >
            Remove
          </button>
        )}
      </div>
      <p className="text-xs text-[var(--og-muted)]">
        JPEG, PNG or WebP, up to 2 MB
      </p>
      {error && (
        <p role="alert" className="og-note og-note--err">
          {error}
        </p>
      )}
    </div>
  );
}

/** Event types the student likes; used for suggestions on the home page. */
export function InterestsForm() {
  const api = useApi<{ available: boolean; interests: string[] }>(
    "/api/me/interests"
  );
  const [edited, setEdited] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  useHashTarget("interests", !!api.data?.available);
  if (api.error && !api.data)
    return (
      <p role="alert" className="og-note og-note--err">
        Your interests didn&apos;t load.
        <button
          type="button"
          onClick={api.reload}
          className="ml-auto underline"
        >
          Retry
        </button>
      </p>
    );
  if (!api.data?.available) return null;
  const picked = edited ?? api.data.interests;

  const save = async () => {
    setBusy(true);
    const res = await send("/api/me/interests", "PUT", { interests: picked });
    setBusy(false);
    setNote(
      res.ok
        ? { ok: true, text: "Interests saved." }
        : { ok: false, text: res.error ?? "Could not save." }
    );
  };

  return (
    <section
      id="interests"
      className="og-glass scroll-mt-24 p-6"
      aria-labelledby="interests-h"
    >
      <h2 id="interests-h" className="og-h2 !text-base">
        Interests
      </h2>
      <p className="og-sub mt-1 text-xs">
        We suggest events of these types on your home page.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {INTERESTS.map((i) => {
          const on = picked.includes(i.value);
          return (
            <button
              key={i.value}
              type="button"
              aria-pressed={on}
              onClick={() => {
                setNote(null);
                setEdited(
                  on
                    ? picked.filter((v) => v !== i.value)
                    : [...picked, i.value]
                );
              }}
              className={`min-h-9 rounded-full border px-3.5 text-sm ${
                on
                  ? "border-[var(--og-violet)] bg-[var(--og-violet)]/20 font-medium"
                  : "border-[var(--og-line-strong)] text-[var(--og-muted)]"
              }`}
            >
              {i.label}
            </button>
          );
        })}
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        {note && (
          <p
            role={note.ok ? "status" : "alert"}
            className={`og-note ${note.ok ? "og-note--ok" : "og-note--err"}`}
          >
            {note.text}
          </p>
        )}
        <button
          type="button"
          className="og-btn og-btn--sm ml-auto"
          disabled={busy || !edited}
          onClick={save}
        >
          {busy ? "Saving…" : "Save interests"}
        </button>
      </div>
    </section>
  );
}
