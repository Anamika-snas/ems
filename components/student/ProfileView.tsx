"use client";

import type React from "react";
import { useEffect, useId, useState } from "react";
import { useSession } from "next-auth/react";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import logger from "@/lib/logger";
import { useDemoRole } from "@/lib/demo";

type Profile = {
  first_name: string;
  last_name: string;
  email: string;
  phone_number: string;
  avatar_url: string | null;
};
type Note = { kind: "ok" | "err"; text: string } | null;

const PHONE_RE = /^[+\d\s\-().]*$/;

function NoteLine({ note }: { note: Note }) {
  if (!note) return null;
  return (
    <p
      role={note.kind === "err" ? "alert" : "status"}
      className={`og-note og-note--${note.kind}`}
    >
      {note.kind === "ok" ? (
        <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
      ) : (
        <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
      )}
      {note.text}
    </p>
  );
}

/** Student profile: identity card + editable details + password. */
export function ProfileView() {
  const { data: session } = useSession();
  const ids = useId();
  const [p, setP] = useState<Profile>({
    first_name: "",
    last_name: "",
    email: "",
    phone_number: "",
    avatar_url: null,
  });
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState<Note>(null);
  // Student demo (no sign-in): sample details, nothing to load or save.
  const demo = useDemoRole() === "student" && !session?.user?.email;

  useEffect(() => {
    if (demo) return;
    let alive = true;
    (async () => {
      try {
        const res = await fetch("/api/me", { cache: "no-store" });
        const body = await res.json().catch(() => ({}));
        // Success bodies are { data: { user } }.
        const u = body?.data?.user;
        if (!alive) return;
        if (!res.ok) {
          setNote({
            kind: "err",
            text: "Couldn't load your profile. Reload to try again.",
          });
        } else if (u) {
          const [first = "", ...rest] = (u.full_name ?? "").split(" ");
          setP({
            first_name: u.first_name ?? first,
            last_name: u.last_name ?? rest.join(" "),
            email: u.email ?? "",
            phone_number: u.phone_number ?? "",
            avatar_url: u.avatar_url ?? null,
          });
        }
      } catch (e) {
        logger.error("[profile] load failed:", e);
        if (alive)
          setNote({ kind: "err", text: "Couldn't load your profile." });
      } finally {
        if (alive) setLoaded(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, [demo]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setNote(null);
    if (demo) {
      setNote({
        kind: "err",
        text: "Demo is view only. Sign up to save a profile.",
      });
      return;
    }
    if (!PHONE_RE.test(p.phone_number)) {
      setNote({
        kind: "err",
        text: "Phone numbers can only use digits, spaces and + - ( ).",
      });
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          first_name: p.first_name.trim() || null,
          last_name: p.last_name.trim() || null,
          phone_number: p.phone_number.trim() || null,
        }),
      });
      const body = await res.json().catch(() => ({}));
      setNote(
        res.ok
          ? { kind: "ok", text: "Profile updated." }
          : { kind: "err", text: body?.error || "Couldn't save. Try again." }
      );
    } finally {
      setSaving(false);
    }
  };

  const shown: Profile = demo
    ? {
        first_name: "Demo",
        last_name: "Student",
        email: "demo.student@mlrit.ac.in",
        phone_number: "",
        avatar_url: null,
      }
    : p;
  const display =
    `${shown.first_name} ${shown.last_name}`.trim() ||
    session?.user?.name ||
    "Student";
  const avatar = p.avatar_url || session?.user?.image;

  const input = (
    k: keyof Omit<Profile, "avatar_url">,
    label: string,
    props: React.InputHTMLAttributes<HTMLInputElement> = {}
  ) => (
    <div>
      <label htmlFor={`${ids}-${k}`} className="sr-only">
        {label}
      </label>
      <input
        id={`${ids}-${k}`}
        className="og-input"
        placeholder={loaded || demo ? label : "Loading…"}
        value={shown[k]}
        onChange={(e) => setP((s) => ({ ...s, [k]: e.target.value }))}
        disabled={(!loaded && !demo) || saving}
        {...props}
      />
    </div>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
      <section
        className="og-glass og-rise flex flex-col items-center self-start p-6 text-center"
        aria-label="Your identity"
      >
        <p className="text-lg font-semibold">{display}</p>
        <p className="og-sub">Student</p>
        <div className="og-role-orb mt-6 !size-36 overflow-hidden !text-4xl font-bold">
          {avatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={avatar} alt="" className="size-full object-cover" />
          ) : (
            display.charAt(0).toUpperCase()
          )}
        </div>
        <p className="og-sub mt-4 max-w-[200px]">
          {avatar
            ? "Photo from your sign-in account."
            : "Sign in with Google to show your photo here."}
        </p>
      </section>

      <div className="space-y-6">
        <form
          onSubmit={save}
          noValidate
          className="og-glass og-rise p-6"
          style={{ ["--i" as string]: 1 }}
          aria-labelledby={`${ids}-h`}
        >
          <h2 id={`${ids}-h`} className="og-h2 mb-5 !text-base">
            Profile Details
          </h2>
          <div className="og-form !w-full space-y-3.5">
            <div className="grid gap-3.5 sm:grid-cols-2">
              {input("first_name", "First name", {
                autoComplete: "given-name",
                maxLength: 100,
              })}
              {input("last_name", "Last name", {
                autoComplete: "family-name",
                maxLength: 100,
              })}
            </div>
            {input("email", "Email", {
              readOnly: true,
              disabled: true,
              title: "Email can't be changed",
            })}
            {input("phone_number", "Phone no.", {
              type: "tel",
              autoComplete: "tel",
              maxLength: 20,
            })}
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
            <div className="mr-auto min-w-0 flex-1">
              <NoteLine note={note} />
            </div>
            <button
              type="submit"
              className="og-btn og-btn--sm"
              disabled={(!loaded && !demo) || saving}
            >
              {saving && (
                <Loader2 className="size-3.5 animate-spin" aria-hidden />
              )}
              {saving ? "Updating…" : "Update"}
            </button>
          </div>
        </form>

        <PasswordForm />

      </div>
    </div>
  );
}

function PasswordForm() {
  const ids = useId();
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNote(null);
    if (!cur || next.length < 8) {
      setNote({
        kind: "err",
        text: "Enter your current password and a new one of 8+ characters.",
      });
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/me/password", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ current_password: cur, new_password: next }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok) {
        setCur("");
        setNext("");
        setNote({ kind: "ok", text: "Password changed." });
      } else {
        setNote({
          kind: "err",
          text: body?.error || "Couldn't change password.",
        });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={submit}
      noValidate
      className="og-glass og-rise p-6"
      style={{ ["--i" as string]: 2 }}
      aria-labelledby={`${ids}-h`}
    >
      <h2 id={`${ids}-h`} className="og-h2 mb-5 !text-base">
        Password
      </h2>
      <div className="og-form grid !w-full gap-3.5 sm:grid-cols-2">
        <div>
          <label htmlFor={`${ids}-c`} className="sr-only">
            Current password
          </label>
          <input
            id={`${ids}-c`}
            type="password"
            className="og-input"
            placeholder="Current password"
            autoComplete="current-password"
            value={cur}
            onChange={(e) => setCur(e.target.value)}
            disabled={busy}
          />
        </div>
        <div>
          <label htmlFor={`${ids}-n`} className="sr-only">
            New password
          </label>
          <input
            id={`${ids}-n`}
            type="password"
            className="og-input"
            placeholder="New password (8+ characters)"
            autoComplete="new-password"
            value={next}
            onChange={(e) => setNext(e.target.value)}
            disabled={busy}
          />
        </div>
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
        <div className="mr-auto min-w-0 flex-1">
          <NoteLine note={note} />
        </div>
        <button
          type="submit"
          className="og-ghost h-7 rounded-[7px] px-3 text-xs"
          disabled={busy}
        >
          {busy ? "Changing…" : "Change password"}
        </button>
      </div>
    </form>
  );
}
