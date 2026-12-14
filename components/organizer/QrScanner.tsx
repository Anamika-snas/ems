"use client";

import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";

/**
 * Camera QR reader. Works in any browser with a camera (decoding is done
 * in JS with jsQR, so no BarcodeDetector needed). Needs https or localhost.
 * The same code is ignored for a few seconds so one pass = one scan.
 */
export function QrScanner({
  onCode,
  paused,
}: {
  onCode: (text: string) => void;
  paused?: boolean;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const last = useRef<{ text: string; at: number } | null>(null);
  const onCodeRef = useRef(onCode);
  const pausedRef = useRef(paused);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    onCodeRef.current = onCode;
    pausedRef.current = paused;
  });

  useEffect(() => {
    let stream: MediaStream | null = null;
    let raf = 0;
    let stopped = false;
    let lastTick = 0;

    const tick = (t: number) => {
      if (stopped) return;
      raf = requestAnimationFrame(tick);
      if (t - lastTick < 120) return; // ~8 reads a second is plenty
      lastTick = t;
      const v = video.current;
      const c = canvas.current;
      if (!v || !c || v.readyState < 2 || pausedRef.current) return;
      const w = Math.min(v.videoWidth, 640);
      const h = Math.round((v.videoHeight / v.videoWidth) * w);
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(v, 0, 0, w, h);
      const code = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, {
        inversionAttempts: "dontInvert",
      });
      if (!code?.data) return;
      const now = Date.now();
      if (last.current?.text === code.data && now - last.current.at < 4000)
        return;
      last.current = { text: code.data, at: now };
      onCodeRef.current(code.data);
    };

    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError("This browser can't open the camera. Type the code instead.");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        if (stopped) return stream.getTracks().forEach((t) => t.stop());
        const v = video.current!;
        v.srcObject = stream;
        await v.play();
        raf = requestAnimationFrame(tick);
      } catch (e) {
        setError(
          e instanceof DOMException && e.name === "NotAllowedError"
            ? "Camera permission was denied. Allow it in the browser, or type the code."
            : "Couldn't start the camera. Type the code instead."
        );
      }
    })();

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  if (error)
    return (
      <p className="grid aspect-square place-items-center rounded-xl border border-dashed border-[var(--og-paper-line)] p-6 text-center text-sm text-[var(--og-paper-muted)]">
        {error}
      </p>
    );

  return (
    <div className="relative aspect-square overflow-hidden rounded-xl bg-black">
      <video ref={video} muted playsInline className="size-full object-cover" />
      <canvas ref={canvas} className="hidden" />
      {/* Aim box */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-[18%] rounded-2xl border-2 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,.35)]"
      />
      {paused && (
        <div className="absolute inset-0 grid place-items-center bg-black/50 text-sm text-white">
          Paused
        </div>
      )}
    </div>
  );
}
