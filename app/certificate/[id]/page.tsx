"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import { CheckCircle2, Printer } from "lucide-react";
import { CertificateSheet } from "@/components/certificates/CertificateSheet";
import { toSheet, type JoinedCertificate } from "@/lib/certificates-view";

/**
 * Public certificate page: anyone with the link can check it is genuine,
 * and the holder prints or saves it as PDF (browser print → A4 landscape).
 */
export default function CertificatePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [cert, setCert] = useState<
    | (JoinedCertificate & { revoked?: boolean; revoke_reason?: string | null })
    | null
  >(null);
  const [missing, setMissing] = useState(false);
  const [origin, setOrigin] = useState("");
  const [qr, setQr] = useState<string>();

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOrigin(window.location.host);
    QRCode.toDataURL(`${window.location.origin}/certificate/${id}`, {
      margin: 1,
      width: 320,
    })
      .then(setQr)
      .catch(() => {});
    fetch(`/api/certificates/${id}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("missing"))))
      .then((j) => setCert(j.data.certificate))
      .catch(() => setMissing(true));
  }, [id]);

  return (
    <main
      id="main"
      tabIndex={-1}
      className="cert-page outline-none min-h-dvh bg-[#0b0b0f] px-4 py-8 text-[#ececf1] sm:py-12"
    >
      <style>{`
        @page { size: A4 landscape; margin: 0; }
        @media print {
          html, body, .cert-page { background: #fff !important; padding: 0 !important; }
          .cert-chrome { display: none !important; }
          /* Only the sheet: no site footer or chat button on the PDF. */
          body * { visibility: hidden; }
          .cert-wrap, .cert-wrap * { visibility: visible; }
          .cert-wrap { position: absolute; inset: 0 auto auto 0; width: 100%; }
          .cert-page ~ *, footer { display: none !important; }
          .cert-wrap { max-width: none !important; }
          * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }
      `}</style>
      <div className="cert-wrap mx-auto max-w-4xl">
        <header className="cert-chrome mb-6 flex flex-wrap items-center justify-between gap-3">
          <Link href="/" className="text-sm font-semibold">
            EMS · MLRIT
          </Link>
          {cert && !cert.revoked && (
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#6d5ee8] px-4 text-sm font-medium text-white hover:bg-[#5f50dc]"
            >
              <Printer className="size-4" aria-hidden />
              Print or save as PDF
            </button>
          )}
        </header>

        {missing ? (
          <div className="cert-chrome rounded-2xl border border-white/10 p-10 text-center">
            <h1 className="text-lg font-semibold">Certificate not found</h1>
            <p className="mt-2 text-sm text-[#a1a1ad]">
              The link is wrong, or the club hasn&apos;t published it.
            </p>
          </div>
        ) : !cert ? (
          <div className="aspect-[297/210] animate-pulse rounded-lg bg-white/5" />
        ) : cert.revoked ? (
          <div
            role="alert"
            className="cert-chrome rounded-2xl border border-red-400/30 bg-red-500/[0.06] p-10 text-center"
          >
            <h1 className="text-lg font-semibold text-red-300">
              This certificate was revoked
            </h1>
            <p className="mt-2 text-sm text-[#a1a1ad]">
              Serial {cert.serial} is no longer valid.
              {cert.revoke_reason ? ` Reason: ${cert.revoke_reason}` : ""}
            </p>
          </div>
        ) : (
          <>
            <h1 className="cert-chrome mb-4 flex items-center gap-2 text-sm text-emerald-300">
              <CheckCircle2 className="size-4" aria-hidden />
              Genuine certificate issued through EMS · {cert.serial}
            </h1>
            <div className="overflow-hidden rounded-lg shadow-2xl shadow-black/40 print:rounded-none print:shadow-none">
              <CertificateSheet
                c={{
                  ...toSheet(cert),
                  verify_url: `${origin}/certificate/${id}`,
                  verify_qr: qr,
                }}
              />
            </div>
          </>
        )}
      </div>
    </main>
  );
}
