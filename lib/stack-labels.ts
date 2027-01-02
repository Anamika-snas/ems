import type { CSSProperties, ReactNode } from "react";

/**
 * Column names for a `.tbl-stack` table, as the CSS strings its cells use as
 * labels on phones (app/globals.css). A heading that is not plain text leaves
 * its cells unlabelled.
 */
export const stackLabels = (heads: ReactNode[]) =>
  Object.fromEntries(
    heads.map((h, i) => [
      `--h${i + 1}`,
      typeof h === "string" && h ? JSON.stringify(h) : "none",
    ])
  ) as CSSProperties;
