/**
 * Small flat version for the header logo. Pass a unique `gradientId` when the
 * mark appears more than once on a page: a gradient defined inside a hidden
 * (display:none) copy can't paint the others.
 */
export function StarMark({
  className = "",
  gradientId = "lp-mark",
}: {
  className?: string;
  gradientId?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      aria-hidden
      focusable="false"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fbe9ff" />
          <stop offset="0.5" stopColor="#b46cf0" />
          <stop offset="1" stopColor="#6a2bb5" />
        </linearGradient>
      </defs>
      <ellipse
        cx="12"
        cy="12"
        rx="9.5"
        ry="8.6"
        fill="none"
        stroke="#c9a4f5"
        strokeOpacity="0.7"
        strokeWidth="1"
        transform="rotate(-18 12 12)"
      />
      <path
        d="M12 3 C12.9 8.4 15.6 11.1 21 12 C15.6 12.9 12.9 15.6 12 21 C11.1 15.6 8.4 12.9 3 12 C8.4 11.1 11.1 8.4 12 3 Z"
        fill={`url(#${gradientId})`}
        transform="rotate(-18 12 12)"
      />
    </svg>
  );
}
