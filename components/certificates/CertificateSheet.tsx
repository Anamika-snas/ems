import { positionLabel, type CertTemplate } from "@/lib/certificates";

export type SheetData = {
  participant_name: string;
  roll_no: string | null;
  kind: "participation" | "winner";
  position: string | null;
  template: CertTemplate;
  serial: string;
  issued_at: string | null;
  event_name: string;
  event_date: string | null;
  club_name: string | null;
  /** Absolute verify link printed on the sheet; omitted in previews. */
  verify_url?: string;
  /** QR image of the verify link; omitted in previews. */
  verify_qr?: string;
};

const fmt = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : null;

const LOOK: Record<
  CertTemplate,
  { sheet: string; title: string; name: string; font: string; band?: string }
> = {
  classic: {
    sheet: "bg-[#fbf8f1] text-[#2a2418]",
    title: "tracking-[0.25em] uppercase text-[#7a5c1e]",
    name: "italic text-[#1c160c]",
    font: "font-['Georgia',_'Times_New_Roman',_serif]",
  },
  modern: {
    sheet: "bg-white text-[#16161b]",
    title: "font-bold tracking-[-0.02em] text-[#16161b]",
    name: "font-bold tracking-[-0.03em] text-[#4b3fd0]",
    font: "font-sans",
    band: "#6d5ee8",
  },
  minimal: {
    sheet: "bg-white text-[#26262c]",
    title: "font-medium tracking-[0.2em] uppercase text-[#6b6b76]",
    name: "font-semibold tracking-[-0.02em] text-[#16161b]",
    font: "font-sans",
  },
};

/**
 * One certificate, A4 landscape. Everything is sized in container units, so
 * the same sheet works as a thumbnail, a preview and a printed page.
 */
export function CertificateSheet({ c }: { c: SheetData }) {
  const look = LOOK[c.template] ?? LOOK.classic;
  const winner = c.kind === "winner";
  const place = positionLabel(c.position);
  const date = fmt(c.event_date);
  return (
    <div className="@container w-full">
      <article
        className={`cert-sheet relative aspect-[297/210] w-full overflow-hidden ${look.sheet} ${look.font}`}
        aria-label={`Certificate for ${c.participant_name}`}
      >
        {c.template === "classic" && (
          <>
            <div className="absolute inset-[2.2cqw] border-[0.35cqw] border-[#b8913f]" />
            <div className="absolute inset-[3cqw] border-[0.12cqw] border-[#b8913f]/70" />
          </>
        )}
        {look.band && (
          <div
            className="absolute inset-y-0 left-0 w-[3.2cqw]"
            style={{ background: look.band }}
          />
        )}
        {c.template === "minimal" && (
          <div className="absolute inset-x-[8cqw] top-[7cqw] h-[0.15cqw] bg-[#26262c]" />
        )}

        <div
          className={`relative flex h-full flex-col items-center justify-center px-[10cqw] text-center ${
            c.template === "modern" ? "items-start pl-[11cqw] text-left" : ""
          }`}
        >
          <p className={`text-[1.6cqw] ${look.title}`}>
            {c.club_name || "EMS · MLRIT"}
          </p>
          <h2
            className={`mt-[1.2cqw] text-[4.2cqw] leading-none ${look.title}`}
          >
            {winner
              ? "Certificate of Achievement"
              : "Certificate of Participation"}
          </h2>
          <p className="mt-[3cqw] text-[1.7cqw] opacity-75">
            This is to certify that
          </p>
          <p className={`mt-[1cqw] text-[5.2cqw] leading-tight ${look.name}`}>
            {c.participant_name}
          </p>
          {c.roll_no && (
            <p className="mt-[0.4cqw] font-mono text-[1.4cqw] tracking-wider opacity-60">
              {c.roll_no}
            </p>
          )}
          <p className="mt-[2cqw] max-w-[70cqw] text-[1.8cqw] leading-relaxed">
            {winner ? (
              <>
                secured <strong>{place || "a winning place"}</strong> in
              </>
            ) : (
              "participated in"
            )}{" "}
            <strong>{c.event_name}</strong>
            {c.club_name && <> organised by {c.club_name}</>}
            {date && <> on {date}</>}.
          </p>

          <div
            className={`absolute inset-x-[10cqw] bottom-[6.5cqw] flex items-end justify-between gap-[4cqw] text-[1.25cqw] ${
              c.template === "modern" ? "left-[11cqw]" : ""
            }`}
          >
            {["Club coordinator", "Faculty coordinator"].map((role) => (
              <div key={role} className="w-[22cqw] text-center">
                <div className="h-[0.12cqw] bg-current opacity-40" />
                <p className="mt-[0.6cqw] opacity-70">{role}</p>
              </div>
            ))}
          </div>
          {c.verify_qr && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={c.verify_qr}
              alt="QR code to verify this certificate"
              className="absolute right-[5cqw] top-[5cqw] size-[8cqw] bg-white"
            />
          )}
          <p className="absolute bottom-[3.4cqw] left-0 right-0 text-center font-mono text-[1cqw] opacity-55">
            {c.serial}
            {c.issued_at && <> · Issued {fmt(c.issued_at)}</>}
            {c.verify_url && <> · Verify at {c.verify_url}</>}
          </p>
        </div>
      </article>
    </div>
  );
}
