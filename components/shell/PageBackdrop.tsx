"use client";

import { usePathname } from "next/navigation";
import { SeasonSky } from "@/components/student/SeasonSky";

/**
 * What lies behind each area of the app, picked by path:
 *   admin, faculty   a still navy sheet, no pictures
 *   club workspace   the seasonal sky as a quiet still
 *   everything else  the moving seasonal sky, with quieter sides on pages that
 *                    use the whole width of the window
 */
export function PageBackdrop() {
  const path = usePathname() ?? "";
  if (/^\/(admin|faculty)(\/|$)/.test(path))
    return <div className="st-official" aria-hidden="true" />;
  return (
    <SeasonSky
      calm={/^\/club(\/|$)/.test(path)}
      full={/^\/(discover|events|clubs|calendar)(\/|$)/.test(path)}
    />
  );
}
