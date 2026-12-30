"use client";

import { posterHues } from "@/components/organizer/format";
import type { DiscoverEvent } from "@/components/discover/types";
import { useState } from "react";
import { FitImg } from "./FitImg";

type Ratio = "1x1" | "16:9" | "21:9";

/** The event's own banner for this shape, or another of its banners. */
export function bannerFor(
  e: Pick<DiscoverEvent, "banners">,
  prefer: Ratio
): string | null {
  const b = e.banners ?? {};
  return b[prefer] || b["16:9"] || b["1x1"] || b["21:9"] || null;
}

/**
 * Event artwork that fills its parent, never cropped (see FitImg): the event's banner when it has one,
 * otherwise a typographic poster in hues seeded from the event id — never
 * another event's artwork.
 */
export function Poster({
  event,
  prefer = "16:9",
  phone,
  eager,
}: {
  event: Pick<DiscoverEvent, "id" | "name" | "banners">;
  prefer?: Ratio;
  /** Shape for small screens, when the box changes shape there. */
  phone?: Ratio;
  eager?: boolean;
}) {
  const [a, b] = posterHues(event.id);
  const src = bannerFor(event, prefer);
  const [broken, setBroken] = useState<string | null>(null);
  if (src && broken !== src)
    return (
      <FitImg
        key={src}
        src={src}
        phoneSrc={phone && bannerFor(event, phone)}
        loading={eager ? "eager" : "lazy"}
        onError={() => setBroken(src)}
      />
    );
  return (
    <span
      className="og-card-type"
      aria-hidden
      style={{ ["--hue-a" as string]: a, ["--hue-b" as string]: b }}
    >
      <strong>{event.name}</strong>
    </span>
  );
}
