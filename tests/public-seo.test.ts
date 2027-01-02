/** Titles, robots.txt and the sitemap of the public pages. */

import { beforeEach, describe, expect, it, vi } from "vitest";

const events = vi.fn();
vi.mock("@/lib/backend", () => ({ getPublicEvents: () => events() }));
vi.mock("@/components/student/EventPage", () => ({ EventPage: () => null }));

import { generateMetadata } from "@/app/(showcase)/events/[id]/page";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";

const meta = (id: string) =>
  generateMetadata({ params: Promise.resolve({ id }) });

describe("public pages for search and share links", () => {
  beforeEach(() =>
    events.mockResolvedValue([
      {
        id: "e1",
        name: "Robo Race",
        description: "Build\n a  robot.",
        banners: { "1x1": "https://x/p.png" },
        club: { name: "Robotics Club" },
      },
    ])
  );

  it("an event has its own title, text and picture", async () => {
    expect(await meta("e1")).toMatchObject({
      title: "Robo Race — EMS.MLRIT",
      description: "Build a robot.",
      openGraph: { images: "https://x/p.png" },
    });
  });

  it("an unknown event or a stopped backend still gets a title", async () => {
    expect((await meta("nope")).title).toBe("Event — EMS.MLRIT");
    events.mockResolvedValue(null);
    expect((await meta("e1")).title).toBe("Event — EMS.MLRIT");
    expect((await sitemap()).length).toBeGreaterThan(3);
  });

  it("the sitemap lists events and clubs", async () => {
    const urls = (await sitemap()).map((u) => new URL(u.url).pathname);
    expect(urls).toContain("/events/e1");
    expect(urls).toContain("/clubs/Robotics%20Club");
  });

  it("robots.txt hides the club portal but not the club list", () => {
    const { disallow } = robots().rules as { disallow: string[] };
    expect(disallow).toContain("/club/");
    expect(disallow.some((d) => "/clubs".startsWith(d))).toBe(false);
  });
});
