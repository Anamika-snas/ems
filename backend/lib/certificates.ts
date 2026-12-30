/**
 * lib/certificates.ts
 *
 * Shared shape for event certificates (public.event_certificates).
 * The certificate is drawn from these fields by CertificateSheet.
 */

export const CERT_TEMPLATES = [
  { value: "classic", label: "Classic", hint: "Serif, framed border" },
  { value: "modern", label: "Modern", hint: "Bold type, accent band" },
  { value: "minimal", label: "Minimal", hint: "Plain and quiet" },
] as const;
export type CertTemplate = (typeof CERT_TEMPLATES)[number]["value"];

export type Certificate = {
  id: string;
  event_id: string;
  club_id: string | null;
  participant_name: string;
  participant_email: string | null;
  roll_no: string | null;
  kind: "participation" | "winner";
  position: string | null;
  template: CertTemplate;
  serial: string;
  status: "draft" | "published";
  issued_at: string | null;
  created_at: string;
};

/** What a sheet needs besides the row. */
export type CertificateContext = {
  event_name: string;
  event_date: string | null;
  club_name: string | null;
};

export const CERT_COLUMNS =
  "id, event_id, club_id, participant_name, participant_email, roll_no, kind, position, template, serial, status, issued_at, created_at";

/** "1" → "1st place", "Runner-up" stays as typed. */
export function positionLabel(p: string | null) {
  if (!p) return "";
  const n = Number(p);
  if (!Number.isInteger(n) || n < 1) return p;
  const s = ["th", "st", "nd", "rd"][
    n % 100 >= 11 && n % 100 <= 13 ? 0 : n % 10 < 4 ? n % 10 : 0
  ];
  return `${n}${s} place`;
}

/** Person key used to avoid duplicates: roll number, else name. */
export const personKey = (roll: string | null, name: string) =>
  (roll || name).trim().toLowerCase();
