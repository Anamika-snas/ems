import { RoleGate } from "@/components/discover/RoleGate";
import { ActivityView } from "@/components/student/ActivityView";

export const metadata = {
  title: "Activity profile — EMS.MLRIT",
  description: "Your record of events, clubs, awards and certificates.",
};

export default function ActivityPage() {
  return (
    <RoleGate allow={["student"]}>
      <ActivityView />
    </RoleGate>
  );
}
