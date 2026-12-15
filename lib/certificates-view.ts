import type { SheetData } from "@/components/certificates/CertificateSheet";
import type { CertTemplate } from "@/lib/certificates";

type One<T> = T | T[] | null;
const one = <T>(v: One<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);

/** A certificate row with its joined event and club → sheet fields. */
export type JoinedCertificate = {
  id: string;
  participant_name: string;
  roll_no: string | null;
  kind: "participation" | "winner";
  position: string | null;
  template: CertTemplate;
  serial: string;
  issued_at: string | null;
  events: One<{
    name: string;
    start_datetime: string | null;
    category?: string | null;
  }>;
  clubs: One<{ name: string }>;
};

export function toSheet(c: JoinedCertificate): SheetData {
  const ev = one(c.events);
  return {
    participant_name: c.participant_name,
    roll_no: c.roll_no,
    kind: c.kind,
    position: c.position,
    template: c.template,
    serial: c.serial,
    issued_at: c.issued_at,
    event_name: ev?.name ?? "Event",
    event_date: ev?.start_datetime ?? null,
    club_name: one(c.clubs)?.name ?? null,
  };
}
