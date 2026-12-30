"use client";

import type { CSSProperties } from "react";
import { useState } from "react";

/** Up to this much is trimmed by "cover"; uploads may drift 3% off shape. */
const SLACK = 0.06;

const FILL: CSSProperties = {
  position: "absolute",
  inset: 0,
  width: "100%",
  height: "100%",
};

/**
 * A picture that fills its box and is never cropped. When its shape is not
 * the box's, the whole picture shows over a blurred copy of itself. The
 * parent needs `position: relative` and `overflow: hidden`, and its CSS sizes
 * the image to the box.
 */
export function FitImg({
  src,
  phoneSrc,
  alt = "",
  loading = "lazy",
  onError,
}: {
  src: string;
  /** Artwork for screens up to 640px wide, where the box is square. */
  phoneSrc?: string | null;
  alt?: string;
  loading?: "lazy" | "eager";
  onError?: () => void;
}) {
  /** The file on screen that doesn't match the box, if any. */
  const [loose, setLoose] = useState<string | null>(null);

  const check = (el: HTMLImageElement | null) => {
    if (!el?.complete || !el.naturalWidth || !el.clientHeight) return;
    const box = el.clientWidth / el.clientHeight;
    const off = Math.abs(el.naturalWidth / el.naturalHeight / box - 1);
    setLoose(off > SLACK ? el.currentSrc || el.src : null);
  };

  return (
    <>
      {loose && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={loose}
          alt=""
          aria-hidden
          style={{
            ...FILL,
            objectFit: "cover",
            filter: "blur(22px) brightness(0.65)",
            transform: "scale(1.15)",
          }}
        />
      )}
      <picture style={{ display: "contents" }}>
        {phoneSrc && <source media="(max-width: 640px)" srcSet={phoneSrc} />}
        <img
          src={src}
          alt={alt}
          loading={loading}
          // A server-rendered image can finish before React listens for load.
          ref={check}
          onLoad={(e) => check(e.currentTarget)}
          onError={onError}
          style={loose ? { ...FILL, objectFit: "contain" } : undefined}
        />
      </picture>
    </>
  );
}
