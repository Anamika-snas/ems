import { afterEach, describe, expect, it, vi } from "vitest";

const catalog = vi.hoisted(() => ({
  data: [] as object[],
  filters: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/resilient-fetch", () => ({ supabaseFetch: vi.fn() }));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    from: () => {
      const query = {
        select: () => query,
        eq: (...args: unknown[]) => {
          catalog.filters(...args);
          return query;
        },
        or: (filter: string) => {
          catalog.filters(filter);
          return query;
        },
        is: (...args: unknown[]) => {
          catalog.filters(...args);
          return query;
        },
        order: () => query,
        range: () => query,
        abortSignal: async () => ({ data: catalog.data, error: null }),
      };
      return query;
    },
  }),
}));

import { answerFromCatalog } from "@/lib/events/chat-catalog";

afterEach(() => {
  catalog.data = [];
  catalog.filters.mockClear();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("published event retrieval", () => {
  const event = {
    id: "new-workshop",
    name: "Robotics Lab Workshop",
    description: "A practical workshop on building mobile robots.",
    additional_details:
      "The lab provides soldering stations. Participants must bring a USB-C cable.",
    start_datetime: "2027-02-22T10:00:00+05:30",
    venue: "Robotics Lab",
    registration_fee: 150,
  };

  function configureCatalog() {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.invalid");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-public-key");
    vi.stubEnv("EMS_CHAT_GEMINI_API_KEY", undefined);
  }

  it("finds a newly published event on the next request and answers follow-ups from its listing", async () => {
    configureCatalog();
    const question = { message: "When is Robotics Lab Workshop?" };
    expect((await answerFromCatalog(question))?.events).toEqual([]);

    catalog.data = [event];
    const reply = await answerFromCatalog(question);
    expect(reply?.answer).toContain("10:00 am IST");
    expect(reply?.events[0]?.href).toBe("/events/new-workshop");
    expect(catalog.filters).toHaveBeenCalledWith("status", "approved");
    expect(catalog.filters).toHaveBeenCalledWith(
      expect.stringContaining("publish_at.lte.")
    );

    const followUp = await answerFromCatalog({
      message: "Do I need to bring a USB-C cable?",
      event_id: event.id,
      catalog_event_id: reply?.catalog_event_id,
    });
    expect(followUp?.answer).toContain(
      "Participants must bring a USB-C cable."
    );
    expect(
      (
        await answerFromCatalog({
          message: "How much is it?",
          catalog_event_id: event.id,
        })
      )?.answer
    ).toContain("₹150");
    expect(
      (
        await answerFromCatalog({
          message: "What prizes does Robotics Lab Workshop offer?",
        })
      )?.answer
    ).toContain("The listing doesn’t specify.");
  });

  it("sends the matched event as grounding for open-ended generation", async () => {
    configureCatalog();
    catalog.data = [event];
    vi.stubEnv("EMS_CHAT_GEMINI_API_KEY", "test-key");
    vi.stubEnv("EMS_CHAT_GEMINI_MODEL", "test-model");
    const generate = vi.fn().mockResolvedValue(
      Response.json({
        candidates: [
          {
            finishReason: "STOP",
            content: {
              parts: [{ text: "The lab provides soldering stations." }],
            },
          },
        ],
      })
    );
    vi.stubGlobal("fetch", generate);

    const reply = await answerFromCatalog({
      message: "Does Robotics Lab Workshop provide soldering stations?",
    });
    expect(reply?.answer).toBe("The lab provides soldering stations.");
    const request = JSON.parse(generate.mock.calls[0][1].body);
    expect(JSON.parse(request.contents[0].parts[0].text)).toMatchObject({
      event: event.name,
      passages: [expect.stringContaining("soldering stations")],
    });
  });
});
