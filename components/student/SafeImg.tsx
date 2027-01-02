"use client";

import type React from "react";
import { useState } from "react";

/**
 * <img> that swaps to `fallback` when the file is missing or broken. Sends no
 * referrer: Google refuses its profile photos (many club logos) with one.
 */
export function SafeImg({
  src,
  fallback,
  alt,
  ...rest
}: Omit<React.ImgHTMLAttributes<HTMLImageElement>, "src"> & {
  src: string | null | undefined;
  alt: string;
  fallback: React.ReactNode;
}) {
  const [broken, setBroken] = useState<string | null>(null);
  if (!src || broken === src) return <>{fallback}</>;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setBroken(src)}
      {...rest}
    />
  );
}
