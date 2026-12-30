import type React from "react";
import Link from "next/link";

/** One dashboard card: title, optional link or control, body. */
export function Widget({
  title,
  href,
  linkLabel = "View all",
  action,
  className = "",
  children,
}: {
  title: string;
  href?: string;
  linkLabel?: string;
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className={`og-paper flex min-w-0 flex-col p-5 ${className}`}
    >
      <div className="mb-4 flex min-h-7 items-center justify-between gap-3">
        <h2 className="text-sm font-semibold">{title}</h2>
        {action}
        {href && (
          <Link
            href={href}
            aria-label={`${linkLabel}: ${title}`}
            className="shrink-0 text-xs text-[var(--og-paper-muted)] underline-offset-4 hover:underline"
          >
            {linkLabel}
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return (
    <p className="my-auto py-8 text-center text-sm text-[var(--og-paper-muted)]">
      {children}
    </p>
  );
}
