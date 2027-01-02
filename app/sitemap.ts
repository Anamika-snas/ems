import type { MetadataRoute } from "next";
import { getPublicEvents } from "@/lib/backend";
import { SITE_URL } from "@/lib/site";

// Asked for at request time: the backend is not running during a build.
export const dynamic = "force-dynamic";

/** Public pages, live events and the clubs that run them. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const events = (await getPublicEvents()) ?? [];
  const clubs = new Set(events.flatMap((e) => e.club?.name ?? []));
  return [
    ...["", "/discover", "/events", "/clubs", "/calendar", "/verify"],
    ...events.map((e) => `/events/${e.id}`),
    ...[...clubs].map((name) => `/clubs/${encodeURIComponent(name)}`),
  ].map((path) => ({ url: SITE_URL + path }));
}
