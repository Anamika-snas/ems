import { EventWizard } from "@/components/organizer/EventWizard";

export const metadata = { title: "Create event — EMS.MLRIT" };

/** Step-by-step event form; starts a draft for the signed-in club. */
export default function CreateEventPage() {
  return <EventWizard />;
}
