"use client";

import logger from "@/lib/logger";
import React, { Suspense, useId, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { signIn, signOut, useSession } from "next-auth/react";
import { supabase } from "@/lib/supabase/browserClient";
import {
  ROLE_HOME,
  toUserRole,
  useUserRole,
} from "@/components/discover/useUserRole";
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
} from "lucide-react";
import { HeroBackdrop } from "@/components/landing/HeroBackdrop";
import { isCollegeEmail } from "@/lib/college/roll";
import { HeroStar, StarMark } from "@/components/landing/HeroStar";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 8;

type Mode = "signin" | "signup";
type Field = "fullName" | "email" | "password";
type Status = "idle" | "submitting" | "success";

const isValidEmailDomain = (value: string) => isCollegeEmail(value);

/**
 * Where to go after signing in. Only same-site paths are honoured, so a
 * crafted ?callbackUrl= can't bounce people to another site.
 */
function safeCallback(raw: string | null) {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/discover";
  if (raw.startsWith("/register")) return "/discover";
  return raw;
}

function validate(
  mode: Mode,
  values: { fullName: string; email: string; password: string }
) {
  const errors: Partial<Record<Field, string>> = {};
  const email = values.email.trim();
  if (mode === "signup" && !values.fullName.trim())
    errors.fullName = "Enter your full name.";
  if (!email) errors.email = "Enter your email address.";
  else if (!EMAIL_RE.test(email))
    errors.email = "Enter a valid email, like you@mlrit.ac.in.";
  else if (mode === "signup" && !isValidEmailDomain(email))
    errors.email = "Use your college email (@mlrit.ac.in).";
  if (!values.password) errors.password = "Enter your password.";
  else if (mode === "signup" && values.password.length < MIN_PASSWORD)
    errors.password = `Use at least ${MIN_PASSWORD} characters.`;
  return errors;
}

function SignInView() {
  const params = useSearchParams();
  // An explicit ?callbackUrl= wins; otherwise each role goes to its home.
  const hasCallback = params.has("callbackUrl");
  const callbackUrl = safeCallback(params.get("callbackUrl"));
  const { data: session, status: sessionStatus } = useSession();
  const signedInRole = useUserRole(
    sessionStatus === "authenticated" ? session?.user?.email : null
  );
  const continueHref = hasCallback
    ? callbackUrl
    : ROLE_HOME[signedInRole ?? "student"];
  // ?mode=signup opens on "Create account" (e.g. from the landing page).
  const [mode, setMode] = useState<Mode>(
    params.get("mode") === "signup" ? "signup" : "signin"
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showForgot, setShowForgot] = useState(false);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<Field, string>>
  >({});
  const ids = useId();
  const busy = status !== "idle";

  const credentialsSignIn = () =>
    signIn("credentials", {
      email: email.trim().toLowerCase(),
      password,
      redirect: false,
    });

  const finish = async () => {
    setStatus("success");
    let target = callbackUrl;
    if (!hasCallback) {
      // Same role lookup the app uses elsewhere; a failure means the
      // default home, and the role pages redirect on from there.
      const { data } = await supabase
        .from("users")
        .select("role")
        .eq("email", email.trim().toLowerCase())
        .maybeSingle();
      target = ROLE_HOME[toUserRole(data?.role)];
    }
    // Full reload so the session is picked up everywhere.
    window.location.replace(target);
  };

  const handleSignIn = async () => {
    const res = await credentialsSignIn();
    if (res?.error) {
      setError(
        res.error === "CredentialsSignin"
          ? "That email and password don't match an account."
          : `Sign in error: ${res.error}`
      );
      setStatus("idle");
      return;
    }
    await finish();
  };

  const handleRegister = async () => {
    const res = await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: email.trim().toLowerCase(),
        password,
        full_name: fullName.trim(),
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      // Server faults aren't the user's to fix; don't show raw DB messages.
      setError(
        res.status >= 500
          ? "We couldn't create your account right now. Please try again later."
          : json.error || "Registration failed. Please try again."
      );
      setStatus("idle");
      return;
    }

    // Registration successful — auto-login
    const signInRes = await credentialsSignIn();
    if (signInRes?.error) {
      setError("Account created, but signing in failed. Please sign in.");
      setMode("signin");
      setStatus("idle");
      return;
    }
    await finish();
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const errors = validate(mode, { fullName, email, password });
    setFieldErrors(errors);
    setError(null);
    if (Object.keys(errors).length) {
      // Move focus to the first field that needs fixing.
      const first = (["fullName", "email", "password"] as Field[]).find(
        (f) => errors[f]
      );
      document.getElementById(`${ids}-${first}`)?.focus();
      return;
    }
    setStatus("submitting");
    try {
      await (mode === "signin" ? handleSignIn() : handleRegister());
    } catch (err) {
      logger.error("[RegisterPage] exception:", err);
      setError("Something went wrong. Please try again.");
      setStatus("idle");
    }
  };

  const switchMode = (m: Mode) => {
    if (busy) return;
    setMode(m);
    setError(null);
    setFieldErrors({});
  };

  const field = (
    name: Field,
    label: string,
    input: React.InputHTMLAttributes<HTMLInputElement>,
    trailing?: React.ReactNode
  ) => {
    const id = `${ids}-${name}`;
    const err = fieldErrors[name];
    return (
      <div>
        <label htmlFor={id} className="sr-only">
          {label}
        </label>
        <div className="az-field">
          <input
            id={id}
            {...input}
            disabled={busy}
            aria-invalid={!!err}
            aria-describedby={err ? `${id}-error` : undefined}
            onInput={() =>
              err && setFieldErrors((prev) => ({ ...prev, [name]: undefined }))
            }
            className={`az-input ${trailing ? "pr-11" : ""}`}
          />
          {trailing}
        </div>
        {err && (
          <p id={`${id}-error`} className="az-err">
            <AlertCircle className="size-3.5 shrink-0" aria-hidden />
            {err}
          </p>
        )}
      </div>
    );
  };

  return (
    <div className="az">
      <HeroBackdrop />

      <Link href="/" aria-label="EMS.MLRIT home" className="az-brand">
        <StarMark className="az-brand-mark" />
        <span>
          EMS<span className="az-brand-dim">.MLRIT</span>
        </span>
      </Link>

      <section className="az-card" aria-labelledby={`${ids}-title`}>
        <HeroStar className="az-star" />
        {sessionStatus === "authenticated" ? (
          /* Already signed in: no form, just the way onward. */
          <>
            <h1 id={`${ids}-title`}>Welcome back</h1>
            <p className="az-sub">
              Signed in as <strong>{session?.user?.email}</strong>
            </p>
            <div className="mt-6 grid gap-3">
              <Link href={continueHref} className="az-btn">
                Continue
                <ArrowUpRight className="size-4" aria-hidden />
              </Link>
              <button
                type="button"
                onClick={() => signOut({ callbackUrl: "/register" })}
                className="az-btn az-ghost"
              >
                Sign out
              </button>
            </div>
          </>
        ) : (
          <>
            <h1 id={`${ids}-title`} className="az-in">
              {mode === "signin" ? "Sign In" : "Sign Up"}
            </h1>
            <p className="az-sub az-in" style={{ ["--d" as string]: 80 }}>
              {mode === "signin"
                ? "Your pass to every club event at MLRIT"
                : "One account for every club at MLRIT"}
            </p>

            {error && (
              <p role="alert" className="az-note az-note--err">
                <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
                {error}
              </p>
            )}
            {status === "success" && (
              <p role="status" className="az-note az-note--ok">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
                {mode === "signin"
                  ? "Signed in. Taking you there…"
                  : "Account created. Taking you there…"}
              </p>
            )}

            <form
              onSubmit={onSubmit}
              noValidate
              aria-busy={busy}
              className="az-in mt-6 space-y-4"
              style={{ ["--d" as string]: 160 }}
            >
              {mode === "signup" &&
                field("fullName", "Full name", {
                  value: fullName,
                  onChange: (e) => setFullName(e.target.value),
                  type: "text",
                  placeholder: "Full name",
                  autoComplete: "name",
                })}
              {field("email", "Email", {
                value: email,
                onChange: (e) => setEmail(e.target.value),
                type: "email",
                inputMode: "email",
                placeholder: "Email (you@mlrit.ac.in)",
                autoComplete: "email",
              })}
              {field(
                "password",
                "Password",
                {
                  value: password,
                  onChange: (e) => setPassword(e.target.value),
                  type: showPassword ? "text" : "password",
                  placeholder: "Password",
                  autoComplete:
                    mode === "signin" ? "current-password" : "new-password",
                },
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  className="az-eye"
                >
                  {showPassword ? (
                    <EyeOff className="size-4" aria-hidden />
                  ) : (
                    <Eye className="size-4" aria-hidden />
                  )}
                </button>
              )}
              <button type="submit" disabled={busy} className="az-btn">
                {status === "submitting" ? (
                  <>
                    <Loader2 className="size-4 animate-spin" aria-hidden />
                    {mode === "signin" ? "Signing in…" : "Creating account…"}
                  </>
                ) : mode === "signin" ? (
                  "Login"
                ) : (
                  "Create account"
                )}
              </button>
            </form>

            {mode === "signup" && (
              <p className="az-note az-note--info">
                Students sign up with their college email (@mlrit.ac.in). Passwords need{" "}
                {MIN_PASSWORD}+ characters.
              </p>
            )}
            {showForgot && mode === "signin" && (
              <p role="status" className="az-note az-note--info">
                Password reset isn&apos;t self-serve yet. Ask your club
                coordinator or the EMS admin to reset it for you.
              </p>
            )}

            <div className="az-row az-in" style={{ ["--d" as string]: 240 }}>
              {mode === "signin" ? (
                <>
                  <button
                    type="button"
                    aria-expanded={showForgot}
                    onClick={() => setShowForgot((v) => !v)}
                  >
                    Forgot Password
                  </button>
                  <button type="button" onClick={() => switchMode("signup")}>
                    Sign Up
                  </button>
                </>
              ) : (
                <>
                  <span>Have an account?</span>
                  <button type="button" onClick={() => switchMode("signin")}>
                    Sign In
                  </button>
                </>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}

export default function RegisterPage() {
  // useSearchParams needs a Suspense boundary for static rendering.
  return (
    <Suspense>
      <SignInView />
    </Suspense>
  );
}
