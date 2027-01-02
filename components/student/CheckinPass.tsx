"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { CheckCircle2, QrCode } from "lucide-react";

/**
 * The student's entry pass: a QR code the organizers scan at the door.
 * Shown only for a confirmed registration (the server checks).
 */
export function CheckinPass({
  eventId,
  eventName,
}: {
  eventId: string;
  eventName: string;
}) {
  const [open, setOpen] = useState(false);
  const [pass, setPass] = useState<{ token: string; img: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);

  // While the pass is on screen, notice when the organizers scan it.
  useEffect(() => {
    if (!open || !pass || checkedAt) return;
    const t = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      fetch(`/api/events/${eventId}/checkin-pass`, { cache: "no-store" })
        .then((r) => r.json())
        .then((b) => setCheckedAt(b?.data?.checked_in_at ?? null))
        .catch(() => {});
    }, 5000);
    return () => clearInterval(t);
  }, [open, pass, checkedAt, eventId]);

  useEffect(() => {
    if (!open || pass) return;
    let off = false;
    fetch(`/api/events/${eventId}/checkin-pass`, { cache: "no-store" })
      .then((r) => r.json())
      .then(async (b) => {
        const token: string | null = b?.data?.token ?? null;
        if (!token)
          throw new Error(
            b?.error || "Your pass appears once your registration is confirmed."
          );
        const img = await QRCode.toDataURL(token, {
          errorCorrectionLevel: "M",
          margin: 1,
          width: 480,
          color: { dark: "#0b0b0f", light: "#ffffff" },
        });
        if (off) return;
        setCheckedAt(b.data.checked_in_at ?? null);
        setPass({ token, img });
      })
      .catch((e: Error) => !off && setError(e.message));
    return () => {
      off = true;
    };
  }, [open, pass, eventId]);

  return (
    <div className="mt-3">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="inline-flex h-10 max-md:h-12 w-full items-center justify-center gap-2 rounded-lg border border-white/15 text-sm font-medium hover:bg-white/[0.04]"
      >
        <QrCode className="size-4" aria-hidden />
        {open ? "Hide entry pass" : "Show entry pass"}
      </button>
      {open && (
        <div className="mt-3 rounded-xl bg-white p-4 text-center text-[#0b0b0f]">
          {error ? (
            <p className="py-6 text-sm">{error}</p>
          ) : !pass ? (
            <div className="mx-auto aspect-square w-full max-w-[220px] max-md:max-w-[280px] animate-pulse rounded-lg bg-black/5" />
          ) : checkedAt ? (
            <p role="status" className="py-6 text-sm">
              <CheckCircle2
                className="mx-auto mb-2 size-10 text-emerald-600"
                aria-hidden
              />
              <strong className="block text-base">
                You&apos;re checked in
              </strong>
              {new Date(checkedAt).toLocaleString("en-IN", {
                dateStyle: "medium",
                timeStyle: "short",
              })}
            </p>
          ) : (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={pass.img}
                alt={`Entry pass QR code for ${eventName}`}
                className="mx-auto aspect-square w-full max-w-[220px] max-md:max-w-[280px]"
              />
              <p className="mt-2 text-xs text-black/60 max-md:text-[13px]">
                Show this at the entrance. One scan per person.
              </p>
              <a
                href={pass.img}
                download={`${eventName.replace(/[^\w-]+/g, "-").toLowerCase()}-pass.png`}
                className="mt-2 inline-block text-xs font-medium underline underline-offset-2 max-md:mt-0 max-md:px-4 max-md:py-3 max-md:text-sm"
              >
                Save image
              </a>
            </>
          )}
        </div>
      )}
    </div>
  );
}
