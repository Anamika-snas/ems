"use client";

import type React from "react";
import { useId, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { AlertCircle, CheckCircle2, Eye, EyeOff, Loader2 } from "lucide-react";
import { DEV_SKIP_PASSWORD } from "@/lib/auth/dev-bypass";
import logger from "@/lib/logger";
import {
  ROLE_HOME,
  fetchMyRole,
  toUserRole,
} from "@/components/discover/useUserRole";
import { ThemeButton } from "@/components/shell/ThemeButton";
import { isCollegeEmail } from "@/lib/college/roll";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 8;

export type Portal = "student" | "club" | "admin";
const PORTAL_TITLE: Record<Portal, string> = {
  student: "Student",
  club: "Club admin",
  admin: "College admin",
};

type Field = "name" | "email" | "password";
type Errors = Partial<Record<Field, string>>;

export function Brand() {
  return (
    <>
      <Link href="/" className="og-brand" aria-label="EMS.MLRIT home">
        <i aria-hidden />
        <span>
          EMS<span className="text-[var(--og-dim)]">.MLRIT</span>
        </span>
      </Link>
      <ThemeButton className="st-icon og-auth-theme" />
    </>
  );
}

function useField(errors: Errors, setErrors: (e: Errors) => void) {
  const ids = useId();
  return (
    name: Field,
    label: string,
    props: React.InputHTMLAttributes<HTMLInputElement>,
    trailing?: React.ReactNode
  ) => {
    const id = `${ids}-${name}`;
    const err = errors[name];
    return (
      <div>
        <label htmlFor={id} className="sr-only">
          {label}
        </label>
        <div className="relative">
          <input
            id={id}
            className={`og-input ${trailing ? "pr-11" : ""}`}
            placeholder={label}
            aria-invalid={!!err}
            aria-describedby={err ? `${id}-err` : undefined}
            onInput={() => err && setErrors({ ...errors, [name]: undefined })}
            {...props}
          />
          {trailing}
        </div>
        {err && (
          <p
            id={`${id}-err`}
            className="mt-1.5 flex items-center gap-1 text-xs text-[var(--og-bad-text)]"
          >
            <AlertCircle className="size-3 shrink-0" aria-hidden /> {err}
          </p>
        )}
      </div>
    );
  };
}

function PasswordToggle({
  shown,
  onToggle,
}: {
  shown: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={shown ? "Hide password" : "Show password"}
      aria-pressed={shown}
      className="absolute right-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-[var(--og-muted)] hover:text-[var(--og-text)]"
    >
      {shown ? (
        <EyeOff className="size-4" aria-hidden />
      ) : (
        <Eye className="size-4" aria-hidden />
      )}
    </button>
  );
}

/**
 * Same-site path from ?callbackUrl=, or null. Anything else (other sites,
 * protocol-relative URLs, auth pages) is ignored so it can't bounce people
 * off-site or into a loop.
 */
function useCallbackPath() {
  const raw = useSearchParams().get("callbackUrl");
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return null;
  if (/^\/(register|login|signup|welcome)\b/.test(raw)) return null;
  return raw;
}

/** Sends a signed-in user on (callback, else their role's home), full reload. */
async function goHome(email: string, callback: string | null) {
  if (callback) {
    window.location.replace(callback);
    return;
  }
  void email;
  const { role } = await fetchMyRole();
  window.location.replace(ROLE_HOME[toUserRole(role)]);
}

/* ─────────────────────────────── Login ─────────────────────────────── */

export function PortalLogin({ portal }: { portal: Portal }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [forgot, setForgot] = useState(false);
  const field = useField(errors, setErrors);
  const callback = useCallbackPath();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const clean = email.trim().toLowerCase();
    const errs: Errors = {};
    // Dev bypass: empty fields are fine, the server picks an account.
    if (!(DEV_SKIP_PASSWORD && !clean) && !EMAIL_RE.test(clean))
      errs.email = "Enter a valid email.";
    if (!password && !DEV_SKIP_PASSWORD) errs.password = "Enter your password.";
    setErrors(errs);
    setError(null);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const res = await signIn("credentials", {
        email: clean,
        password,
        devPortal: portal,
        redirect: false,
      });
      if (res?.error) {
        setError(
          res.error === "CredentialsSignin"
            ? "That email and password don't match an account."
            : "Couldn't sign in right now. Try again."
        );
        return;
      }
      setDone(true);
      await goHome(clean, callback);
    } catch (err) {
      logger.error("[portal-login] failed:", err);
      setError("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="og-auth">
      <Brand />
      <form
        onSubmit={submit}
        noValidate
        aria-busy={busy}
        className="og-form og-rise"
      >
        <h1 className="og-auth-title !text-[28px]">
          {PORTAL_TITLE[portal]} <em>Login</em>
        </h1>
        <div className="mt-9 space-y-4">
          {error && (
            <p role="alert" className="og-note og-note--err">
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
              {error}
            </p>
          )}
          {done && (
            <p role="status" className="og-note og-note--ok">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
              Signed in. Taking you there…
            </p>
          )}
          {DEV_SKIP_PASSWORD && (
            <p role="note" className="og-note">
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
              Dev mode: just press Login. Or type an account&apos;s email to
              pick one.
            </p>
          )}
          {field("email", "Email", {
            type: "email",
            inputMode: "email",
            autoComplete: "email",
            value: email,
            onChange: (e) => setEmail(e.target.value),
            disabled: busy,
          })}
          {field(
            "password",
            DEV_SKIP_PASSWORD ? "Password (optional)" : "Password",
            {
              type: show ? "text" : "password",
              autoComplete: "current-password",
              value: password,
              onChange: (e) => setPassword(e.target.value),
              disabled: busy,
            },
            <PasswordToggle shown={show} onToggle={() => setShow((v) => !v)} />
          )}
        </div>
        <div className="mt-7 flex flex-col items-center gap-3">
          <button type="submit" className="og-btn min-w-28" disabled={busy}>
            {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
            {busy ? "Signing in…" : "Login"}
          </button>
          <button
            type="button"
            className="og-link"
            aria-expanded={forgot}
            onClick={() => setForgot((v) => !v)}
          >
            Forgot password?
          </button>
          {forgot && (
            <p role="status" className="og-note og-note--info w-full">
              Password reset isn&apos;t self-serve yet. Ask the EMS admin to
              reset it for you.
            </p>
          )}
          {portal === "student" && (
            <p className="og-sub">
              New here?{" "}
              <Link
                href={`/signup/student${callback ? `?callbackUrl=${encodeURIComponent(callback)}` : ""}`}
                className="og-link !text-[var(--og-text)]"
              >
                Create an account
              </Link>
            </p>
          )}
          {portal === "club" && (
            <p className="og-sub text-center">
              New club? Club accounts are set up by the EMS admin.
            </p>
          )}
          <Link href="/welcome" className="og-link">
            ← Choose a different role
          </Link>
        </div>
      </form>
    </div>
  );
}

/* ─────────────────────────────── Signup ────────────────────────────── */

/**
 * Student signup. Club accounts are created by the EMS admin from the admin
 * console, so there is no club signup form.
 */
export function PortalSignup() {
  const callback = useCallbackPath();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<string | null>(null);
  const [error, setError] = useState<React.ReactNode>(null);
  const [errors, setErrors] = useState<Errors>({});
  const field = useField(errors, setErrors);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const clean = email.trim().toLowerCase();
    const errs: Errors = {};
    if (!name.trim()) errs.name = "Enter your name.";
    if (!EMAIL_RE.test(clean)) errs.email = "Enter a valid email.";
    else if (!isCollegeEmail(clean))
      errs.email = "Use your college email (@mlrit.ac.in).";
    if (password.length < MIN_PASSWORD)
      errs.password = `Use at least ${MIN_PASSWORD} characters.`;
    setErrors(errs);
    setError(null);
    if (Object.keys(errs).length) return;

    setBusy(true);
    try {
      setStep("Creating your account…");
      const reg = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: clean,
          password,
          full_name: name.trim(),
        }),
      });
      const regJson = await reg.json().catch(() => ({}));
      if (!reg.ok) {
        setError(
          reg.status >= 500 ? (
            "We couldn't create your account right now. Try again later."
          ) : regJson.error?.includes("already exists") ? (
            <>
              That email already has an account.{" "}
              <Link href="/login/student" className="underline">
                Log in
              </Link>{" "}
              instead.
            </>
          ) : (
            regJson.error || "Registration failed. Please try again."
          )
        );
        return;
      }

      setStep("Signing you in…");
      const res = await signIn("credentials", {
        email: clean,
        password,
        redirect: false,
      });
      if (res?.error) {
        setError("Account created, but signing in failed. Please log in.");
        return;
      }

      setStep("All set. Taking you in…");
      window.location.replace(callback ?? "/discover");
    } catch (err) {
      logger.error("[student-signup] failed:", err);
      setError("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="og-auth">
      <Brand />
      <form
        onSubmit={submit}
        noValidate
        aria-busy={busy}
        className="og-form og-rise"
      >
        <h1 className="og-auth-title !text-[28px]">
          Student <em>Signup</em>
        </h1>
        <div className="mt-9 space-y-4">
          {error && (
            <p role="alert" className="og-note og-note--err">
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>{error}</span>
            </p>
          )}
          {field("name", "Name", {
            autoComplete: "name",
            value: name,
            onChange: (e) => setName(e.target.value),
            disabled: busy,
          })}
          {field("email", "Email", {
            type: "email",
            inputMode: "email",
            autoComplete: "email",
            value: email,
            onChange: (e) => setEmail(e.target.value),
            disabled: busy,
          })}
          {field(
            "password",
            `Password (${MIN_PASSWORD}+ characters)`,
            {
              type: show ? "text" : "password",
              autoComplete: "new-password",
              value: password,
              onChange: (e) => setPassword(e.target.value),
              disabled: busy,
            },
            <PasswordToggle shown={show} onToggle={() => setShow((v) => !v)} />
          )}
        </div>
        <div className="mt-7 flex flex-col items-center gap-3">
          <button type="submit" className="og-btn min-w-28" disabled={busy}>
            {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
            {busy ? "Working…" : "Create account"}
          </button>
          {busy && step && (
            <p role="status" className="og-sub">
              {step}
            </p>
          )}
          <p className="og-sub">
            Have an account?{" "}
            <Link
              href={`/login/student${callback ? `?callbackUrl=${encodeURIComponent(callback)}` : ""}`}
              className="og-link !text-[var(--og-text)]"
            >
              Log in
            </Link>
          </p>
          <Link href="/welcome" className="og-link">
            ← Choose a different role
          </Link>
        </div>
      </form>
    </div>
  );
}
