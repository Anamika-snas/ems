"use client";

import { useState } from "react";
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
  const status =
    done?.src === image ? (done.ok ? "complete" : "error") : "generating";

  if (seen === image)
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={image}
        alt=""
        className="block w-full object-cover"
        style={{ aspectRatio, background: "#18181b" }}
      />
    );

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
          if (el?.complete && el.naturalWidth > 0) {
            shown.add(image);
            setDone((prev) =>
              prev?.src === image ? prev : { src: image, ok: true }
            );
          }
        }}
        onLoad={() => {
          shown.add(image);
          setDone({ src: image, ok: true });
        }}
        onError={() => setDone({ src: image, ok: false })}
      />
    </RefineFrame>
  );
}
