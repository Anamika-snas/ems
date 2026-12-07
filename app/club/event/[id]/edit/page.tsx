import { EventWizard } from "@/components/organizer/EventWizard";

export const metadata = { title: "Edit event — EMS.MLRIT" };

/** The same step-by-step form, for one of the club's own events. */
export default async function EditEventPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <EventWizard eventId={id} />;
}
