"use client";

import dynamic from "next/dynamic";

// The chat launcher is a floating button that is never part of the first paint,
// so its code (panel, icons, styles) loads in a separate chunk after hydration
// instead of weighing down every route's initial bundle.
const EquinoxChat = dynamic(
  () => import("./EquinoxChat").then((m) => m.EquinoxChat),
  { ssr: false }
);

export function EquinoxChatLazy() {
  return <EquinoxChat />;
}
