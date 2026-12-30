"use client";

import { useState } from "react";
import { FitImg } from "@/components/student/FitImg";
import { RefineFrame } from "@/components/ui/refine-frame";

/** Posters already shown this visit: they appear at once next time. */
const shown = new Set<string>();

/**
 * Poster image that reveals through RefineFrame. It shows the blurred,
 * working look until the image loads, then sharpens into place.
 * The frame is sized by its parent: width is huge so the parent caps it.
 */
export function PosterReveal({
  image,
  aspectRatio,
}: {
  image: string;
  aspectRatio: string;
}) {
  // Keep the src with the result, so a new image starts over as "generating".
  const [done, setDone] = useState<{ src: string; ok: boolean } | null>(null);
  const [seen] = useState(() => (shown.has(image) ? image : null));
  const [loose, setLoose] = useState<string | null>(null);
  /** A poster of another shape skips the frame, which would crop it. */
  const loaded = (el: HTMLImageElement) => {
    shown.add(image);
    const [w, h] = aspectRatio.split("/").map(Number);
    if (Math.abs(el.naturalWidth / el.naturalHeight / (w / h) - 1) > 0.06)
      setLoose(image);
    setDone((prev) => (prev?.src === image ? prev : { src: image, ok: true }));
  };
  const status =
    done?.src === image ? (done.ok ? "complete" : "error") : "generating";

  // FitImg shows any shape whole, and at once.
  if (loose === image || seen === image) return <FitImg src={image} />;
  return (
    <RefineFrame
      status={status}
      aspectRatio={aspectRatio}
      width={1200}
      radius={0}
      background="#18181b"
      color="#f5f5f5"
      showStatus={false}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={image}
        alt=""
        loading="lazy"
        // SSR images can finish loading before hydration, so React never sees
        // their onLoad. Check on mount. Returning prev keeps this from looping.
        ref={(el) => {
          if (el?.complete && el.naturalWidth > 0 && done?.src !== image)
            loaded(el);
        }}
        onLoad={(e) => loaded(e.currentTarget)}
        onError={() => setDone({ src: image, ok: false })}
      />
    </RefineFrame>
  );
}
