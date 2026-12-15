"use client";

import type React from "react";
import { useState } from "react";
import { useRouter } from "next/navigation";

/** Type the ID printed on a certificate; opens its verification page. */
export function VerifyForm() {
  const router = useRouter();
  const [serial, setSerial] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/certificates/verify?serial=${encodeURIComponent(serial.trim())}`
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok)
        throw new Error(body?.error ?? "Could not check. Try again.");
      router.push(`/certificate/${body.data.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not check.");
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mx-auto w-full max-w-md">
      <h1 className="og-h1">Verify a certificate</h1>
      <p className="og-sub mt-2">
        Enter the ID at the bottom of the certificate, or scan its QR code with
        your phone.
      </p>
      <label className="mt-6 block">
        <span className="og-label">Certificate ID</span>
        <input
          className="og-input font-mono uppercase"
          value={serial}
          onChange={(e) => setSerial(e.target.value)}
          placeholder="EMS-2026-1A2B3C4D5E"
          autoComplete="off"
          spellCheck={false}
          maxLength={40}
          required
          aria-invalid={!!error}
          aria-describedby={error ? "verify-err" : undefined}
        />
      </label>
      {error && (
        <p id="verify-err" role="alert" className="og-note og-note--err mt-3">
          {error}
        </p>
      )}
      <button type="submit" className="og-btn mt-4" disabled={busy}>
        {busy ? "Checking…" : "Verify"}
      </button>
    </form>
  );
}
