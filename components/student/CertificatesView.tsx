"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { Award, ExternalLink } from "lucide-react";
import { useMyBookings } from "@/components/discover/useMyBookings";
import { CertificateSheet } from "@/components/certificates/CertificateSheet";
import { toSheet, type JoinedCertificate } from "@/lib/certificates-view";
import { Poster } from "./Poster";

type Mine = JoinedCertificate & { event_id: string };

/**
 * Certificates the clubs published for this student (by email or roll
 * number), then attended events whose certificate hasn't been issued yet.
 */
export function CertificatesView() {
  const { data: session, status: auth } = useSession();
  const email =
    auth === "authenticated" ? (session?.user?.email ?? null) : null;
  const { bookings, status } = useMyBookings(email);
  const [now] = useState(() => Date.now());
  const [certs, setCerts] = useState<Mine[] | null>(null);

  useEffect(() => {
    if (!email) return;
    fetch("/api/me/certificates", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("load"))))
      .then((j) => setCerts(j.data?.certificates ?? []))
      .catch(() => setCerts([]));
  }, [email]);

  const issuedFor = useMemo(
    () => new Set((certs ?? []).map((c) => c.event_id)),
    [certs]
  );
  const awaiting = useMemo(
    () =>
      bookings.filter(
        (b) =>
          b.registration_status === "approved" &&
          b.pass_type !== "waitlist" &&
          !issuedFor.has(b.event_id) &&
          new Date(
            b.event.end_datetime || b.event.start_datetime || 0
          ).getTime() < now
      ),
    [bookings, now, issuedFor]
  );
  const loading =
    auth === "loading" || (email && (status === "loading" || certs === null));

  if (loading)
    return (
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="og-skel aspect-[16/11]" />
        ))}
      </div>
    );

  return (
    <div className="flex flex-col gap-10">
      {certs && certs.length > 0 && (
        <section aria-labelledby="issued">
          <h2 id="issued" className="mb-4 text-base font-semibold">
            Issued{" "}
            <span className="font-normal text-[var(--og-muted)]">
              {certs.length}
            </span>
          </h2>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {certs.map((c) => {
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
                        {sheet.club_name && ` · ${sheet.club_name}`}
                      </span>
                    </span>
                    <Link
                      href={`/certificate/${c.id}`}
                      className="flex shrink-0 items-center gap-1 text-xs text-[var(--og-muted)] hover:text-[var(--og-text)]"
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
        <section aria-labelledby="awaiting">
          <h2 id="awaiting" className="mb-2 text-base font-semibold">
            Awaiting certificate
          </h2>
          <p className="mb-4 flex items-center gap-2 text-sm text-[var(--og-muted)]">
            <Award className="size-4 shrink-0" aria-hidden />
            Events you attended. They show above once the club publishes
            certificates.
          </p>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {awaiting.map((b) => (
              <article key={b.id} className="st-cert">
                <div className="st-cert-art">
                  <Poster event={b.event} />
                  <span className="relative text-xs font-medium text-white/70">
                    Not issued yet
                  </span>
                </div>
                <div className="st-cert-foot">
                  <Link
                    href={`/events/${b.event.id}`}
                    className="min-w-0 truncate hover:underline"
                  >
                    {b.event.name}
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {!certs?.length && awaiting.length === 0 && (
        <div className="og-glass p-8 text-center">
          <p className="font-semibold">Nothing here yet</p>
          <p className="og-sub mt-1">Attend an event and it shows up here.</p>
          <Link href="/bookings" className="og-btn mt-5">
            My bookings
          </Link>
        </div>
      )}
    </div>
  );
}
