import type React from "react";
import type { LucideIcon } from "lucide-react";

/** Every student and club page: one width, one header, content below. */
export function Page({
  title,
  sub,
  action,
  children,
}: {
  title: string;
  sub?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto flex w-full max-w-7xl min-w-0 flex-col gap-6 max-md:gap-4">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl leading-tight font-semibold tracking-[-0.02em] sm:text-[28px]">
            {title}
          </h1>
          {sub && (
            <p className="mt-1.5 max-w-2xl text-sm text-[var(--og-muted)]">
              {sub}
            </p>
          )}
        </div>
        {action}
      </header>
      {children}
    </div>
  );
}

/** A titled card. */
export function Panel({
  title,
  count,
  action,
  className = "",
  children,
}: {
  title: string;
  count?: number;
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className={`og-paper flex min-w-0 flex-col p-5 ${className}`}
    >
      <div className="mb-4 flex min-h-7 flex-wrap items-center justify-between gap-3 max-md:mb-3">
        <h2 className="text-sm font-semibold max-md:text-[15px]">
          {title}
          {count !== undefined && (
            <span className="ml-2 font-normal text-[var(--og-paper-muted)]">
              {count}
            </span>
          )}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** "Nothing here" message: a card of its own, or bare inside a Panel. */
export function EmptyCard({
  Icon,
  title,
  text,
  action,
  bare,
}: {
  Icon: LucideIcon;
  title: string;
  text?: React.ReactNode;
  action?: React.ReactNode;
  bare?: boolean;
}) {
  return (
    <div
      className={`grid place-content-center justify-items-center gap-1.5 text-center ${
        bare
          ? "my-auto py-8 max-md:py-4"
          : "og-paper min-h-72 p-6 max-md:min-h-60"
      }`}
    >
      <span className="mb-2 grid size-12 place-items-center rounded-full bg-[var(--og-paper-2)] text-[var(--og-violet-2)]">
        <Icon className="size-5" aria-hidden />
      </span>
      <p className="font-semibold">{title}</p>
      {text && (
        <p className="max-w-sm text-sm text-[var(--og-paper-muted)]">{text}</p>
      )}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

/** Row of number cards. */
export function StatCards({
  items,
  className = "lg:grid-cols-4",
}: {
  items: { label: string; value: React.ReactNode; Icon: LucideIcon }[];
  className?: string;
}) {
  return (
    <dl className={`grid grid-cols-2 gap-4 max-md:gap-3 ${className}`}>
      {items.map(({ label, value, Icon }) => (
        <div key={label} className="og-paper min-w-0 p-5">
          <dt className="flex justify-between gap-2 text-xs text-[var(--og-paper-muted)] [overflow-wrap:anywhere]">
            {label}
            <Icon
              className="size-4 shrink-0 text-[var(--og-violet-2)]"
              aria-hidden
            />
          </dt>
          <dd className="mt-2 text-2xl font-semibold tracking-[-0.02em] break-words">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
