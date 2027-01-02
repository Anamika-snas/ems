import {
  eventStage,
  STAGE_LABEL,
  STAGE_TONE,
  type LifecycleEvent,
  type Stage,
} from "@/lib/events/lifecycle";

const TONE_COLOR = {
  muted: "var(--dz-muted, #64748b)",
  warn: "var(--dz-warn, #b45309)",
  info: "var(--dz-info, #0369a1)",
  ok: "var(--dz-ok, #047857)",
  err: "var(--dz-err, #b91c1c)",
} as const;

/** Lifecycle stage chip; works in light and dark (colour from theme tokens). */
export function StageBadge({
  event,
  stage,
  className = "",
}: {
  event?: LifecycleEvent;
  stage?: Stage;
  className?: string;
}) {
  const s = stage ?? eventStage(event ?? {});
  return (
    <span
      className={`inline-flex h-5 items-center whitespace-nowrap rounded-md border px-2 text-[10px] font-bold uppercase tracking-wide ${className}`}
      style={{
        // Part text colour, so it stays readable on light and dark.
        color: `color-mix(in srgb, ${TONE_COLOR[STAGE_TONE[s]]} 50%, currentColor)`,
        borderColor: `color-mix(in srgb, ${TONE_COLOR[STAGE_TONE[s]]} 35%, transparent)`,
        background: `color-mix(in srgb, ${TONE_COLOR[STAGE_TONE[s]]} 12%, transparent)`,
      }}
    >
      {STAGE_LABEL[s]}
    </span>
  );
}
