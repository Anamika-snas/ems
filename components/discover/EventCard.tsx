import type { CSSProperties } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { skyCardStyle } from "@/lib/events/sky-themes";
import { PosterReveal } from "@/components/discover/PosterReveal";

/**
 * Recommendation card: poster on top (kept unobscured, category chip in the
 * corner), then a two-line title and one metadata line. Fixed slots keep
 * every card in a row the same height. With the event's `theme_colors` it
 * wears the colours the club picked for the event page.
 */
export function EventCard({
  href,
  title,
  category,
  meta,
  image,
  themeColors,
  className = "",
}: {
  href: string;
  title: string;
  category: string;
  meta?: string;
  image: string;
  themeColors?: unknown;
  className?: string;
}) {
  const sky = skyCardStyle(themeColors);
  return (
    <Link
      href={href}
      className={`group dz-card flex min-w-0 flex-col overflow-hidden ${className}`}
      data-themed={sky ? "true" : undefined}
      style={sky as CSSProperties | undefined}
    >
      <div className="dz-media aspect-[16/9]">
        <PosterReveal image={image} aspectRatio="16 / 9" />
        <span className="dz-chip dz-dark-chip absolute left-2.5 top-2.5 z-10 max-w-[calc(100%-20px)] truncate">
          {category}
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-2 p-3.5">
        <h3 className="line-clamp-2 text-sm font-semibold leading-snug">
          {title}
        </h3>
        <div className="mt-auto flex items-center justify-between gap-2">
          <span className="min-w-0 truncate text-xs text-zinc-600 dark:text-zinc-400">
            {meta}
          </span>
          <ArrowUpRight
            className="size-4 shrink-0 text-faint transition-colors group-hover:text-black dark:group-hover:text-white"
            aria-hidden
          />
        </div>
      </div>
    </Link>
  );
}
