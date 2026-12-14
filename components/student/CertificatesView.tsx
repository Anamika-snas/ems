"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { Award, Download, Eye } from "lucide-react";
import { useMyBookings } from "@/components/discover/useMyBookings";
import { Poster } from "./Poster";

/**
 * Certificates. EMS has no certificate table or issuing flow yet, so each
 * attended (confirmed, ended) event shows as "awaiting certificate" with
 * view/download disabled, rather than inventing files.
 */
export function CertificatesView() {
  const { data: session, status: auth } = useSession();
  const email =
    auth === "authenticated" ? (session?.user?.email ?? null) : null;
  const mine = useMyBookings(email);
  const { bookings, status } = mine;
  const [now] = useState(() => Date.now());

  const attended = useMemo(
    () =>
      bookings.filter(
        (b) =>
          b.registration_status === "approved" &&
          b.pass_type !== "waitlist" &&
          new Date(
            b.event.end_datetime || b.event.start_datetime || 0
          ).getTime() < now
      ),
    [bookings, now]
  );
  const loading = auth === "loading" || (email && status === "loading");

  return (
    <>
      <p className="og-note og-note--info mb-6">
        <Award className="mt-0.5 size-4 shrink-0" aria-hidden />
        Clubs don&apos;t issue certificates through EMS yet. Events you attended
        are listed here and will unlock once they do.
      </p>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {loading
          ? [0, 1, 2].map((i) => (
              <div key={i} className="og-skel aspect-[16/11]" />
            ))
          : attended.map((b, i) => (
              <article
                key={b.id}
                className="st-cert og-rise"
                style={{ ["--i" as string]: i }}
              >
                <div className="st-cert-art">
                  <Poster event={b.event} />
                  <span className="relative text-xs font-medium text-white/70">
                    Awaiting certificate
                  </span>
                </div>
                <div className="st-cert-foot">
                  <Link
                    href={`/events/${b.event.id}`}
                    className="min-w-0 truncate hover:underline"
                  >
                    {b.event.name}
                  </Link>
                  <span className="flex shrink-0 gap-1 text-[#9b97b5]">
                    <Eye
                      className="size-4"
                      aria-label="View (not available yet)"
                    />
                    <Download
                      className="size-4"
                      aria-label="Download (not available yet)"
                    />
                  </span>
                </div>
              </article>
            ))}
      </div>
      {!loading && attended.length === 0 && (
        <div className="og-glass p-8 text-center">
          <p className="font-semibold">Nothing here yet</p>
          <p className="og-sub mt-1">Attend an event and it shows up here.</p>
          <Link href="/bookings" className="og-btn mt-5">
            My bookings
          </Link>
        </div>
      )}
    </>
  );
}
