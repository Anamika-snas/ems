import { chatRequestSchema, chatResponseSchema } from "@/lib/equinox-chat";
import { answerFromCatalog } from "@/lib/events/chat-catalog";

export async function POST(request: Request) {
  const input = chatRequestSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!input.success) {
    return Response.json({ error: "Invalid chat message." }, { status: 400 });
  }

  const catalogReply = await answerFromCatalog(input.data);
  if (catalogReply) return Response.json(catalogReply);

  const baseUrl =
    process.env.EQUINOX_CHAT_API_URL?.trim() ||
    (process.env.NODE_ENV === "development" ? "http://127.0.0.1:8000" : "");
  const { event_id, message, conversation_id, conversation_history } =
    input.data;

  try {
    const endpoint = new URL(`${baseUrl.replace(/\/+$/, "")}/api/chat`);
    if (!["http:", "https:"].includes(endpoint.protocol)) {
      throw new Error("Invalid chatbot backend protocol");
    }

    const upstream = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(25000),
      body: JSON.stringify({
        message,
        conversation_id,
        conversation_history,
        bot_id: "ems",
        page_context: event_id ? { page_type: "event", event_id } : undefined,
      }),
    });

    if (upstream.status === 429) {
      return Response.json({ error: "Rate limit reached." }, { status: 429 });
    }
    if (upstream.ok) {
      const reply = chatResponseSchema.safeParse(await upstream.json());
      if (reply.success) return Response.json(reply.data);
    }
  } catch {
    // Network failures and invalid upstream replies use the same retry UI.
  }

  return Response.json({ error: "Assistant unavailable." }, { status: 503 });
}
