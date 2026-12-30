"use client";

import type React from "react";
import { useId, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { AlertCircle, CheckCircle2, Eye, EyeOff, Loader2 } from "lucide-react";
import logger from "@/lib/logger";
import {
  ROLE_HOME,
  fetchMyRole,
  toUserRole,
} from "@/components/discover/useUserRole";
import { AuthScreen } from "@/components/auth/AuthScreen";
import { callbackPath } from "@/lib/auth/callback-path";
import { isCollegeEmail } from "@/lib/college/roll";

/** Dev buttons on the login form. The server still needs DEV_SKIP_LOGIN=true
 * and a non-production build before it honours them. */
const DEV_SKIP_BUTTONS =
  process.env.NODE_ENV !== "production" &&
  process.env.NEXT_PUBLIC_DEV_SKIP_LOGIN === "true";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 8;

type Field = "name" | "email" | "password";
type Errors = Partial<Record<Field, string>>;

function useField(errors: Errors, setErrors: (e: Errors) => void) {
  const ids = useId();
  return function renderField(
    name: Field,
    label: string,
    props: React.InputHTMLAttributes<HTMLInputElement>,
    trailing?: React.ReactNode
  ) {
    const id = `${ids}-${name}`;
    const err = errors[name];
    return (
      <div>
        <label htmlFor={id} className="og-label">
          {label}
        </label>
        <div className="relative">
          <input
            id={id}
            className={`og-input ${trailing ? "!pr-12" : ""}`}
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
            className="mt-1.5 flex items-center gap-1.5 text-sm text-[var(--og-bad-text)]"
          >
            <AlertCircle className="size-4 shrink-0" aria-hidden /> {err}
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
      className="au-eye"
    >
      {shown ? (
        <EyeOff className="size-4" aria-hidden />
      ) : (
        <Eye className="size-4" aria-hidden />
      )}
    </button>
  );
}

const useCallbackPath = () =>
  callbackPath(useSearchParams().get("callbackUrl"));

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

/**
 * The one sign-in form. Students, clubs, admins and faculty all use their
 * email; the account's role decides where they land.
 */
export function PortalLogin() {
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
  const next = callback ? `?callbackUrl=${encodeURIComponent(callback)}` : "";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const clean = email.trim().toLowerCase();
    const errs: Errors = {};
    if (!EMAIL_RE.test(clean)) errs.email = "Enter a valid email.";
    if (!password) errs.password = "Enter your password.";
    setErrors(errs);
    setError(null);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const res = await signIn("credentials", {
        email: clean,
        password,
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

  /** Dev only: sign in as the first account of a role, no email or password. */
  const devSkip = async (role: string) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await signIn("credentials", {
        devSkip: "1",
        devRole: role,
        redirect: false,
      });
      if (res?.error) {
        setError(`No active ${role} account found (or DEV_SKIP_LOGIN is off).`);
        return;
      }
      setDone(true);
      await goHome("", callback);
    } catch (err) {
      logger.error("[portal-login] dev skip failed:", err);
      setError("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthScreen>
      <form
        onSubmit={submit}
        noValidate
        aria-busy={busy}
        className="au-form og-rise"
      >
        <h1>Sign in to EMS</h1>
        <p className="au-lead">Events, passes and certificates for MLRIT.</p>
        <div className="au-fields">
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
            "Password",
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
        <button
          type="submit"
          className="og-btn au-submit"
          disabled={busy || done}
        >
          {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {busy ? "Signing in…" : "Sign in"}
        </button>
        <div className="au-more">
          <Link href={`/signup/student${next}`} className="au-link">
            Create a student account
          </Link>
          <button
            type="button"
            className="au-link"
            aria-expanded={forgot}
            onClick={() => setForgot((v) => !v)}
          >
            Forgot password?
          </button>
          {DEV_SKIP_BUTTONS && (
            <div className="w-full border-t border-dashed border-[var(--og-line)] pt-4">
              <p className="og-sub mb-2 text-center">
                Dev only: skip login as the first…
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                {["student", "club", "admin", "faculty"].map((r) => (
                  <button
                    key={r}
                    type="button"
                    className="og-btn og-btn--sm"
                    disabled={busy}
                    onClick={() => devSkip(r)}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        {forgot && (
          <p role="status" className="og-note og-note--info mt-2">
            You can&apos;t reset it here yet. Ask the EMS admin to reset it for
            you.
          </p>
        )}
        <p className="au-foot">
          Club, faculty and admin accounts are set up by the EMS admin.
        </p>
      </form>
    </AuthScreen>
  );
}

/* ─────────────────────────────── Signup ────────────────────────────── */

/**
 * Student signup. Club accounts are created by the EMS admin from the admin
 * console, so there is no club signup form.
 */
export function PortalSignup() {
  const callback = useCallbackPath();
  const next = callback ? `?callbackUrl=${encodeURIComponent(callback)}` : "";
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
              <Link href="/login" className="underline">
                Sign in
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
        setError("Account created, but signing in failed. Try signing in.");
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
    <AuthScreen>
      <form
        onSubmit={submit}
        noValidate
        aria-busy={busy}
        className="au-form og-rise"
      >
        <h1>Create your account</h1>
        <p className="au-lead">For MLRIT students. Use your college email.</p>
        <div className="au-fields">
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
        <button type="submit" className="og-btn au-submit" disabled={busy}>
          {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {busy ? "Working…" : "Create account"}
        </button>
        {busy && step && (
          <p role="status" className="au-more">
            {step}
          </p>
        )}
        <p className="au-more !justify-start">
          Have an account?
          <Link href={`/login${next}`} className="au-link">
            Sign in
          </Link>
        </p>
      </form>
    </AuthScreen>
  );
}
