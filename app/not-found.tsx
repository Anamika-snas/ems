import Link from "next/link";

export const metadata = { title: "Page not found — EMS.MLRIT" };

/** Any address that matches no page. */
export default function NotFound() {
  return (
    <main
      id="main"
      tabIndex={-1}
      className="outline-none grid min-h-screen place-content-center justify-items-center gap-3 bg-white px-6 text-center text-zinc-900 dark:bg-[#0b0b0f] dark:text-zinc-100"
    >
      <p className="text-sm font-medium text-zinc-600 dark:text-zinc-400">
        404
      </p>
      <h1 className="text-2xl font-semibold tracking-[-0.02em] sm:text-3xl">
        We couldn&apos;t find that page
      </h1>
      <p className="max-w-sm text-sm text-zinc-600 dark:text-zinc-400">
        The link may be old or mistyped. Your events and account are fine.
      </p>
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        <Link
          href="/"
          className="inline-flex h-10 items-center rounded-lg bg-[#6d5ee8] px-4 text-sm font-medium text-white hover:bg-[#5b4fd1]"
        >
          Go home
        </Link>
        <Link
          href="/events"
          className="inline-flex h-10 items-center rounded-lg border border-zinc-300 px-4 text-sm font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-900"
        >
          Browse events
        </Link>
      </div>
    </main>
  );
}
