"use client";

import type React from "react";
import { Children, useLayoutEffect, useRef } from "react";

const ROW = 4;
const GAP = 16;

/**
 * Cards of different heights packed without holes. The order in the page
 * stays the order given, so reading and tabbing follow the sort.
 */
export function Masonry({
  children,
  className,
}: {
  children: React.ReactNode;
  /** Column classes, for example "sm:grid-cols-2 lg:grid-cols-3". */
  className: string;
}) {
  const grid = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const cells = [...grid.current!.children] as HTMLElement[];
    const fit = (cell: HTMLElement) => {
      const h = (cell.firstElementChild as HTMLElement | null)?.offsetHeight;
      if (h) cell.style.gridRowEnd = `span ${Math.ceil((h + GAP) / ROW)}`;
    };
    cells.forEach(fit);
    const watch = new ResizeObserver((entries) =>
      entries.forEach((e) => fit(e.target.parentElement!))
    );
    cells.forEach(
      (c) => c.firstElementChild && watch.observe(c.firstElementChild)
    );
    return () => watch.disconnect();
  }, [children]);

  return (
    <div
      ref={grid}
      className={`grid gap-x-4 ${className}`}
      style={{ gridAutoRows: ROW }}
    >
      {Children.map(children, (child) => (
        <div className="min-w-0">{child}</div>
      ))}
    </div>
  );
}
