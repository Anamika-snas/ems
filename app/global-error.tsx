"use client";

import { useEffect } from "react";
import Link from "next/link";
import logger from "@/lib/logger";
import "./globals.css";

/**
 * Shown instead of a page that crashed. Not error.tsx: an error boundary at the
 * root made fast pages fail to hydrate now and then (React error 418).
 * Replaces the root layout, so it brings its own <html>.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  useEffect(() => {
    logger.error("[page]", error);
  }, [error]);
  return (
    <html lang="en" className="dark">
      <title>Something went wrong — EMS.MLRIT</title>
      <body className="font-sans">
        <main
          id="main"
          role="alert"
          className="grid min-h-screen place-content-center justify-items-center gap-3 bg-white px-6 text-center text-zinc-900 dark:bg-[#0b0b0f] dark:text-zinc-100"
        >
          <h1 className="text-2xl font-semibold tracking-[-0.02em] sm:text-3xl">
            Something went wrong on this page
          </h1>
          <p className="max-w-sm text-sm text-zinc-600 dark:text-zinc-400">
            Nothing you saved is lost. Try again, or go back to the start.
          </p>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={reset}
              className="inline-flex h-10 items-center rounded-lg bg-[#6d5ee8] px-4 text-sm font-medium text-white hover:bg-[#5b4fd1]"
            >
              Try again
            </button>
            <Link
              href="/"
              className="inline-flex h-10 items-center rounded-lg border border-zinc-300 px-4 text-sm font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-900"
            >
              Go home
            </Link>
          </div>
        </main>
      </body>
    </html>
  );
}
