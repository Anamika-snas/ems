import { RoleGate } from "@/components/discover/RoleGate";
import { StudentRailShell } from "@/components/student/StudentRailShell";
import { BookingsView } from "@/components/student/BookingsView";

export default function BookingsPage() {
  return (
    <RoleGate allow={["student"]}>
      <StudentRailShell
        title="My registrations"
        sub="Your event passes, teams and past events."
      >
        <BookingsView />
      </StudentRailShell>
    </RoleGate>
  );
}
