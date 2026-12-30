import { RoleGate } from "@/components/discover/RoleGate";
import { StudentRailShell } from "@/components/student/StudentRailShell";
import { CertificatesView } from "@/components/student/CertificatesView";

export const metadata = {
  title: "Certificates — EMS.MLRIT",
  description: "Certificates from events you attended.",
};

export default function CertificatesPage() {
  return (
    <RoleGate allow={["student"]}>
      <StudentRailShell
        title="Certificates"
        sub="Certificates from events you took part in."
      >
        <CertificatesView />
      </StudentRailShell>
    </RoleGate>
  );
}
