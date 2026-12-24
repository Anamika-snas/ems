import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/equinox/chat/route";
import { answerFromCatalog } from "@/lib/events/chat-catalog";

vi.mock("@/lib/events/chat-catalog", () => ({
  answerFromCatalog: vi.fn().mockResolvedValue(null),
}));

function ask(message = "What is Equinox 2.0?") {
  return POST(
    new Request("http://localhost/api/equinox/chat", {
      method: "POST",
      body: JSON.stringify({ message, conversation_history: [] }),
    })
  );
}

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Equinox chat without its companion service", () => {
  it("answers the default Equinox prompt on a fresh deployment", async () => {
    vi.stubEnv("EQUINOX_CHAT_API_URL", undefined);
    const upstream = vi.fn();
    vi.stubGlobal("fetch", upstream);

    const response = await ask();
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      status: "success",
      answer: expect.stringContaining("two-day E-Summit"),
    });
    expect(upstream).not.toHaveBeenCalled();
  });

  it("returns the published summit dates and venue when the backend is down", async () => {
    vi.stubEnv("EQUINOX_CHAT_API_URL", "http://127.0.0.1:8000");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Offline")));

    const response = await ask("When and where is Equinox?");
    const reply = await response.json();
    expect(response.status).toBe(200);
    expect(reply.answer).toContain("30–31 October");
    expect(reply.answer).toContain("MLR Institute of Technology, Hyderabad");
  });

  it("keeps published EMS event answers ahead of the fallback", async () => {
    const reply = {
      status: "success" as const,
      conversation_id: crypto.randomUUID(),
      answer: "Workshop Carnival starts at 9:30 pm IST.",
      suggestions: [],
      events: [],
      sources: [],
    };
    vi.mocked(answerFromCatalog).mockResolvedValueOnce(reply);

    expect(await (await ask("When is Workshop Carnival?")).json()).toEqual(
      reply
    );
  });
});
