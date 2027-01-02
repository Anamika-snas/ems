import { categoryBadge, categoryLabel } from "@/lib/events/lifecycle";

/** Upper-case category chip (HACKATHON, CULTURAL…), light and dark. */
export function CategoryBadge({
  category,
  className = "",
}: {
  category: string | null | undefined;
  className?: string;
}) {
  const text = categoryBadge(category);
  if (!text) return null;
  return (
    <span
      title={categoryLabel(category) ?? undefined}
      className={`inline-flex h-5 items-center whitespace-nowrap rounded-md border px-2 text-[10px] font-bold tracking-wider ${className}`}
      style={{
        // Part text colour, so it stays readable on light and dark.
        color:
          "color-mix(in srgb, var(--dz-accent, #7c3aed) 50%, currentColor)",
        borderColor:
          "color-mix(in srgb, var(--dz-accent, #7c3aed) 40%, transparent)",
        background:
          "color-mix(in srgb, var(--dz-accent, #7c3aed) 12%, transparent)",
      }}
    >
      {text}
    </span>
  );
}
