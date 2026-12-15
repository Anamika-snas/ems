import { RoleGate } from "@/components/discover/RoleGate";
import { DashboardView } from "@/components/student/DashboardView";

export const metadata = {
  title: "Home — EMS.MLRIT",
  description: "Your events, deadlines and certificates.",
};

export default function StudentHomePage() {
  return (
    <RoleGate allow={["student"]}>
      <DashboardView />
    </RoleGate>
  );
}
