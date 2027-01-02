import type { Metadata } from "next";
import { getPublicEvents } from "@/lib/backend";
import { SHARE_IMAGE } from "@/lib/site";
import { EventPage } from "@/components/student/EventPage";

type Props = { params: Promise<{ id: string }> };

/** The event's own name, text and poster for tabs, search and shared links. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const event = (await getPublicEvents())?.find((e) => e.id === id);
  if (!event) return { title: "Event — EMS.MLRIT" };
  const poster = Object.values(event.banners ?? {})[0];
  return {
    title: `${event.name} — EMS.MLRIT`,
    description:
      event.description?.replace(/\s+/g, " ").trim().slice(0, 160) ||
      `${event.name} at MLRIT: date, venue and registration.`,
    openGraph: {
      siteName: "EMS.MLRIT",
      type: "website",
      images: poster || SHARE_IMAGE,
    },
  };
}

export default async function EventDetailPage({ params }: Props) {
  const { id } = await params;
  return <EventPage eventId={id} />;
}
