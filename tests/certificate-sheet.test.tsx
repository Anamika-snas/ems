import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { CertificateSheet } from "@/components/certificates/CertificateSheet";

const base = {
  participant_name: "Asha Rao",
  roll_no: "24R21A0501",
  position: null,
  serial: "EMS-2026-ABCDEF1234",
  issued_at: "2026-02-01T10:00:00Z",
  event_name: "Hack Night",
  event_date: "2026-01-20T10:00:00Z",
  club_name: "CIE MLRIT",
};

describe("CertificateSheet", () => {
  it.each(["classic", "modern", "minimal"] as const)(
    "renders the %s template",
    (template) => {
      const html = renderToStaticMarkup(
        <CertificateSheet c={{ ...base, kind: "participation", template }} />
      );
      expect(html).toContain("Certificate of Participation");
      expect(html).toContain("Asha Rao");
      expect(html).toContain("Hack Night");
      expect(html).toContain("EMS-2026-ABCDEF1234");
    }
  );

  it("names the place on a winner certificate", () => {
    const html = renderToStaticMarkup(
      <CertificateSheet
        c={{ ...base, kind: "winner", position: "2", template: "modern" }}
      />
    );
    expect(html).toContain("Certificate of Achievement");
    expect(html).toContain("2nd place");
  });
});
