/**
 * lib/clubs/cover.ts
 *
 * Soft gradient shown where a club has no banner. The colour comes from the
 * accent the club chose, or else from its name, so a club always looks the
 * same. Partly see-through, so it suits the light and the dark theme.
 */

import { ACCENTS } from "@/lib/clubs/page-settings";

/** 0-359, spread evenly over names. */
export function clubHue(name: string) {
  let h = 0;
  for (const ch of name.trim().toLowerCase())
    h = (h * 31 + ch.codePointAt(0)!) % 9973;
  return (h * 137) % 360;
}

export function clubGradient(name: string, accent?: string) {
  const hue = clubHue(name);
  const chosen = accent && accent !== ACCENTS[0].hex ? accent : null;
  const main = chosen ?? `hsl(${hue} 65% 62%)`;
  const second = chosen
    ? `color-mix(in oklab, ${chosen} 55%, white)`
    : `hsl(${(hue + 55) % 360} 65% 64%)`;
  const soft = (c: string, pct: number) =>
    `color-mix(in srgb, ${c} ${pct}%, transparent)`;
  return [
    `radial-gradient(110% 150% at 0% 0%, ${soft(main, 72)}, transparent 65%)`,
    `radial-gradient(110% 150% at 100% 100%, ${soft(second, 62)}, transparent 65%)`,
    `linear-gradient(${soft(main, 26)}, ${soft(second, 26)})`,
  ].join(", ");
}
