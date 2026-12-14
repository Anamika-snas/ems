"use client";

import dynamic from "next/dynamic";
import { useCallback, useState } from "react";
import { useAmbience } from "./event-ambience";

// The sky's code (noise, canvas) loads only when an event page opens.
const NebulaLayer = dynamic(
  () => import("./NebulaLayer").then((m) => m.NebulaLayer),
  { ssr: false }
);

/**
 * The slot the event sky is drawn in. Lives in the app frame, so the sky
 * sits behind the top bar and the sidebar and survives the page change long
 * enough to fade out. Renders nothing while no event page is open.
 */
export function EventAmbience() {
  const target = useAmbience();
  // Stays up after `target` goes null, until the layer has faded out.
  const [alive, setAlive] = useState(false);
  if (target && !alive) setAlive(true);
  const gone = useCallback(() => setAlive(false), []);
  if (!alive) return null;
  return <NebulaLayer target={target} onGone={gone} />;
}
