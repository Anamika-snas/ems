import { RoleGate } from "@/components/discover/RoleGate";
import { StudentRailShell } from "@/components/student/StudentRailShell";
import { FeedbackList } from "@/components/student/FeedbackList";

export const metadata = {
  title: "Feedback — EMS.MLRIT",
  description: "Rate the events you attended.",
};

export default function FeedbackPage() {
  return (
    <RoleGate allow={["student"]}>
      <StudentRailShell title="Feedback" sub="Rate the events you attended.">
        <FeedbackList />
      </StudentRailShell>
    </RoleGate>
  );
}
