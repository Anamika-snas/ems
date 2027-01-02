"use client";

import type React from "react";
import { useEffect, useId, useState } from "react";
import { useSession } from "next-auth/react";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import logger from "@/lib/logger";
import { InterestsForm, PhotoButtons } from "./ProfileExtras";
import { renewSession } from "@/lib/renew-session";
import { readSessionState, useSessionState } from "@/lib/session-state";

type Profile = {
  first_name: string;
  last_name: string;
  email: string;
  phone_number: string;
  avatar_url: string | null;
};
type Note = { kind: "ok" | "err"; text: string } | null;
/** From /api/me: worked out from the college email (section is typed). */
type College = {
  roll_no: string | null;
  branch: string | null;
  year_of_study: number | null;
  department: string | null;
  section: string | null;
};

const ORDINAL = ["", "1st", "2nd", "3rd", "4th"];
export const yearLabel = (y: number | null) =>
  y && ORDINAL[y] ? `${ORDINAL[y]} year` : null;
const SECTION_RE = /^[A-Za-z0-9]{0,5}$/;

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
  const [p, setP] = useSessionState<Profile>("profile", {
    first_name: "",
    last_name: "",
    email: "",
    phone_number: "",
    avatar_url: null,
  });
  const [college, setCollege] = useSessionState<College | null>(
    "profile:college",
    null
  );
  const [section, setSection] = useSessionState("profile:section", "");
  const [loaded, setLoaded] = useSessionState("profile:loaded", false);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState<Note>(null);

  useEffect(() => {
    let alive = true;
    const before = readSessionState("profile");
    const sectionBefore = readSessionState("profile:section");
    (async () => {
      try {
        const res = await fetch("/api/me", { cache: "no-store" });
        const body = await res.json().catch(() => ({}));
        // Success bodies are { data: { user } }.
        const u = body?.data?.user;
        if (!alive) return;
        if (!res.ok) {
          setNote({ kind: "err", text: "Couldn't load your profile." });
        } else if (
          before &&
          (readSessionState("profile") !== before ||
            readSessionState("profile:section") !== sectionBefore)
        ) {
          // Typing started while this refreshed: don't overwrite it.
        } else if (u) {
          // A new account is named after its roll number: not a real name.
          const c: College | null = body?.data?.college ?? null;
          const full: string = u.full_name ?? "";
          const [first = "", ...rest] = (
            full.toLowerCase() === c?.roll_no?.toLowerCase() ? "" : full
          ).split(" ");
          setP({
            first_name: u.first_name ?? first,
            last_name: u.last_name ?? rest.join(" "),
            email: u.email ?? "",
            phone_number: u.phone_number ?? "",
            avatar_url: u.avatar_url ?? null,
          });
          setCollege(c);
          setSection(c?.section ?? "");
          // Only now: saving a form that never loaded would blank the details.
          setLoaded(true);
        }
      } catch (e) {
        logger.error("[profile] load failed:", e);
        if (alive)
          setNote({ kind: "err", text: "Couldn't load your profile." });
      }
    })();
    return () => {
      alive = false;
    };
  }, [attempt, setCollege, setLoaded, setP, setSection]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setNote(null);
    if (!PHONE_RE.test(p.phone_number)) {
      setNote({
        kind: "err",
        text: "Phone numbers can only use digits, spaces and + - ( ).",
      });
      return;
    }
    if (college && !SECTION_RE.test(section.trim())) {
      setNote({
        kind: "err",
        text: "Section is letters or digits only, like A or B2.",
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
          ...(college ? { section: section.trim().toUpperCase() || null } : {}),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok && college)
        setCollege({
          ...college,
          section: section.trim().toUpperCase() || null,
        });
      setNote(
        res.ok
          ? { kind: "ok", text: "Profile updated." }
          : { kind: "err", text: body?.error || "Couldn't save. Try again." }
      );
    } catch {
      setNote({ kind: "err", text: "Network error. Try again." });
    } finally {
      setSaving(false);
    }
  };

  const shown: Profile = p;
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
      <label htmlFor={`${ids}-${k}`} className="og-label">
        {label}
      </label>
      <input
        id={`${ids}-${k}`}
        className="og-input"
        value={shown[k]}
        onChange={(e) => setP((s) => ({ ...s, [k]: e.target.value }))}
        disabled={!loaded || saving}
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
        <p className="og-sub">
          {[
            college?.department || college?.branch,
            yearLabel(college?.year_of_study ?? null),
          ]
            .filter(Boolean)
            .join(" · ") || "Student"}
        </p>
        {college?.roll_no && (
          <p className="og-sub mt-1 font-mono text-xs tracking-wider">
            {college.roll_no}
          </p>
        )}
        <div className="og-role-orb mt-6 !size-36 overflow-hidden !text-4xl font-bold">
          {avatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={avatar} alt="" className="size-full object-cover" />
          ) : (
            display.charAt(0).toUpperCase()
          )}
        </div>
        <PhotoButtons
          hasPhoto={!!p.avatar_url}
          onChange={(avatar_url) => setP((s) => ({ ...s, avatar_url }))}
        />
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

          {college && (
            <div className="mt-6">
              <h3 className="og-h2 mb-1 !text-sm">College details</h3>
              <p className="og-sub mb-3 !text-xs">
                Roll number, branch, year and department come from your college
                email.
              </p>
              <dl className="grid gap-3 sm:grid-cols-2">
                {(
                  [
                    ["Roll number", college.roll_no],
                    ["Department", college.department],
                    ["Branch", college.branch],
                    ["Year", yearLabel(college.year_of_study)],
                  ] as const
                ).map(([label, value]) => (
                  <div
                    key={label}
                    className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2"
                  >
                    <dt className="og-sub !text-xs">{label}</dt>
                    <dd className="mt-0.5 text-sm font-medium">
                      {value || "—"}
                    </dd>
                  </div>
                ))}
                <div>
                  <dt>
                    <label
                      htmlFor={`${ids}-section`}
                      className="og-sub !text-xs"
                    >
                      Section
                    </label>
                  </dt>
                  <dd>
                    <input
                      id={`${ids}-section`}
                      className="og-input mt-1 uppercase"
                      placeholder="e.g. A"
                      value={section}
                      maxLength={5}
                      onChange={(e) => setSection(e.target.value)}
                      disabled={!loaded || saving}
                    />
                  </dd>
                </div>
              </dl>
              {!college.roll_no && (
                <p className="og-sub mt-3 !text-xs">
                  Your email isn&apos;t a college roll-number email, so these
                  can&apos;t be filled in automatically.
                </p>
              )}
            </div>
          )}
          <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
            <div className="mr-auto min-w-0 flex-1">
              <NoteLine note={note} />
            </div>
            {!loaded && note && (
              <button
                type="button"
                className="og-ghost h-8 text-xs"
                onClick={() => {
                  setNote(null);
                  setAttempt((n) => n + 1);
                }}
              >
                Retry
              </button>
            )}
            <button
              type="submit"
              className="og-btn og-btn--sm"
              disabled={!loaded || saving}
            >
              {saving && (
                <Loader2 className="size-3.5 animate-spin" aria-hidden />
              )}
              {saving ? "Updating…" : "Update"}
            </button>
          </div>
        </form>

        <InterestsForm />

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
        await renewSession(next);
        setCur("");
        setNext("");
        setNote({ kind: "ok", text: "Password changed." });
      } else {
        setNote({
          kind: "err",
          text: body?.error || "Couldn't change password.",
        });
      }
    } catch {
      setNote({ kind: "err", text: "Network error. Try again." });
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
          <label htmlFor={`${ids}-c`} className="og-label">
            Current password
          </label>
          <input
            id={`${ids}-c`}
            type="password"
            className="og-input"
            autoComplete="current-password"
            value={cur}
            onChange={(e) => setCur(e.target.value)}
            disabled={busy}
          />
        </div>
        <div>
          <label htmlFor={`${ids}-n`} className="og-label">
            New password (8+ characters)
          </label>
          <input
            id={`${ids}-n`}
            type="password"
            className="og-input"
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
