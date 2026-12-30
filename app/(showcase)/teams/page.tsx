import { RoleGate } from "@/components/discover/RoleGate";
import { StudentRailShell } from "@/components/student/StudentRailShell";
import { TeamsView } from "@/components/student/TeamsView";

export const metadata = {
  title: "Teams — EMS.MLRIT",
  description: "Your event teams and invitations.",
};

export default function TeamsPage() {
  return (
    <RoleGate allow={["student"]}>
      <StudentRailShell
        title="Teams"
        sub="Your teams, invitations and team events you can join."
      >
        <TeamsView />
      </StudentRailShell>
    </RoleGate>
  );
}
