import { RoleGate } from "@/components/discover/RoleGate";
import { StudentRailShell } from "@/components/student/StudentRailShell";
import { SuggestView } from "@/components/student/SuggestView";

export const metadata = {
  title: "Suggest an event — EMS.MLRIT",
  description: "Tell the college what event you want on campus.",
};

export default function SuggestPage() {
  return (
    <RoleGate allow={["student"]}>
      <StudentRailShell
        title="Suggest an event"
        sub="Send the college an idea and follow what happens to it."
      >
        <SuggestView />
      </StudentRailShell>
    </RoleGate>
  );
}
