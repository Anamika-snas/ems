"use client";

import { useState } from "react";
import Link from "next/link";
import { Award, ExternalLink } from "lucide-react";
import type { MyRegistrationRow } from "@/types/api";
import { useApi } from "@/components/admin/kit";
import { shortRange } from "@/components/organizer/format";
import { EmptyCard, Panel } from "@/components/shell/Page";
import { CertificateSheet } from "@/components/certificates/CertificateSheet";
import { toSheet, type JoinedCertificate } from "@/lib/certificates-view";
import { categoryLabel } from "@/lib/events/lifecycle";

type Mine = JoinedCertificate & { event_id: string };
const categoryOf = (c: Mine) =>
  (Array.isArray(c.events) ? c.events[0] : c.events)?.category ?? "";
const yearOf = (c: Mine) => c.issued_at?.slice(0, 4) ?? "";

/**
 * Certificates the clubs published for this student (by email or roll
 * number), then attended events whose certificate hasn't been issued yet.
 */
export function CertificatesView() {
  const api = useApi<{ certificates: Mine[] }>("/api/me/certificates");
  const regs = useApi<{ registrations: MyRegistrationRow[] }>(
    "/api/me/registrations"
  );
  const [now] = useState(() => Date.now());
  const certs = api.data?.certificates ?? null;
  const failed = !!api.error && !certs;
  const [year, setYear] = useState("");
  const [category, setCategory] = useState("");

  const years = [...new Set((certs ?? []).map(yearOf).filter(Boolean))].sort(
    (a, b) => b.localeCompare(a)
  );
  const categories = [
    ...new Set((certs ?? []).map(categoryOf).filter(Boolean)),
  ].sort();
  const shown = (certs ?? []).filter(
    (c) =>
      (!year || yearOf(c) === year) && (!category || categoryOf(c) === category)
  );

  // Checked in, over, and no certificate yet. Unknown until both lists load.
  const issuedFor = new Set((certs ?? []).map((c) => c.event_id));
  const awaiting = certs
    ? (regs.data?.registrations ?? []).filter(
        (r) =>
          r.checked_in_at &&
          !issuedFor.has(r.event_id) &&
          Date.parse(r.event.end_datetime || r.event.start_datetime || "") < now
      )
    : [];
  const loading = (!api.data && !api.error) || (!regs.data && !regs.error);

  if (loading)
    return (
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="og-skel aspect-[16/11]" />
        ))}
      </div>
    );

  return (
    <div className="flex flex-col gap-6">
      {failed && (
        <p role="alert" className="og-note og-note--err">
          Your certificates didn&apos;t load.
          <button
            type="button"
            onClick={api.reload}
            className="ml-auto underline"
          >
            Retry
          </button>
        </p>
      )}
      {!failed && regs.error && !regs.data && (
        <p role="alert" className="og-note og-note--err">
          Events still waiting for a certificate didn&apos;t load.
          <button
            type="button"
            onClick={regs.reload}
            className="ml-auto underline"
          >
            Retry
          </button>
        </p>
      )}
      {certs && certs.length > 0 && (
        <section aria-labelledby="issued">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <h2
              id="issued"
              className="mr-auto text-base font-semibold max-sm:basis-full"
            >
              Issued{" "}
              <span className="font-normal text-[var(--og-muted)]">
                {shown.length === certs.length
                  ? certs.length
                  : `${shown.length} of ${certs.length}`}
              </span>
            </h2>
            <label>
              <span className="sr-only">Year</span>
              <select
                value={year}
                onChange={(e) => setYear(e.target.value)}
                className="og-input h-9 w-auto"
              >
                <option value="">All years</option>
                {years.map((y) => (
                  <option key={y}>{y}</option>
                ))}
              </select>
            </label>
            <label>
              <span className="sr-only">Event category</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="og-input h-9 w-auto"
              >
                <option value="">All categories</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {categoryLabel(c) ?? c}
                  </option>
                ))}
              </select>
            </label>
            <Link href="/verify" className="og-ghost h-9">
              Verify a certificate
            </Link>
          </div>
          {shown.length === 0 && (
            <p className="og-sub">No certificates match these filters.</p>
          )}
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((c) => {
              const sheet = toSheet(c);
              return (
                <article key={c.id} className="st-cert">
                  <Link
                    href={`/certificate/${c.id}`}
                    className="block overflow-hidden"
                    aria-label={`Open certificate for ${sheet.event_name}`}
                  >
                    <CertificateSheet c={sheet} />
                  </Link>
                  <div className="st-cert-foot">
                    <span className="min-w-0">
                      <span className="block truncate">{sheet.event_name}</span>
                      <span className="block text-xs text-[var(--og-muted)]">
                        {c.kind === "winner" ? "Winner" : "Participation"}
                        {yearOf(c) && ` · ${yearOf(c)}`}
                        {sheet.club_name && ` · ${sheet.club_name}`}
                      </span>
                    </span>
                    <Link
                      href={`/certificate/${c.id}`}
                      className="flex shrink-0 items-center gap-1 text-xs text-[var(--og-muted)] hover:text-[var(--og-text)] max-md:min-h-11 max-md:px-1 max-md:text-sm"
                    >
                      Open
                      <ExternalLink className="size-3.5" aria-hidden />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {awaiting.length > 0 && (
        <Panel title="Awaiting certificate" count={awaiting.length}>
          <p className="mb-4 flex items-center gap-2 text-sm text-[var(--og-muted)]">
            <Award className="size-4 shrink-0" aria-hidden />
            Events you attended. They show above once the club publishes
            certificates.
          </p>
          <ul className="divide-y divide-[var(--og-line)]">
            {awaiting.map((r) => (
              <li key={r.id}>
                <Link
                  href={`/events/${r.event_id}`}
                  className="block py-3 hover:underline"
                >
                  <strong className="block text-sm">{r.event.name}</strong>
                  <span className="og-sub block text-xs">
                    {[
                      shortRange(r.event.start_datetime, r.event.end_datetime),
                      r.event.club,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {certs?.length === 0 && regs.data && awaiting.length === 0 && (
        <EmptyCard
          Icon={Award}
          title="Nothing here yet"
          text="Attend an event and it shows up here."
          action={
            <Link href="/bookings" className="og-btn">
              My events
            </Link>
          }
        />
      )}
    </div>
  );
}
