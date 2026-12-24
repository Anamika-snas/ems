import type { ChatReply } from "@/lib/equinox-chat";

const subEvents = [
  "Spotlight",
  "Crossroads",
  "Startup Expo",
  "Brand Battles",
  "IPL Auction",
  "Hustle Mania",
  "Internship Drive",
  "Startup Poly",
  "E-Cell Meet",
  "Pitch Deck",
];

// Summit facts from the companion chatbot’s brochure-based knowledge, version 2.0.
export function answerWithoutEquinoxBackend(
  message: string,
  conversationId?: string
): ChatReply {
  const query = message
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  const isEquinox = /\b(?:equinox|equniox)\b/.test(query);
  const asksDate = /\b(?:when|dates?|schedule|year|time)\b/.test(query);
  const asksVenue = /\b(?:where|venue|location|address)\b/.test(query);
  const asksList = /\b(?:events|competitions|activities)\b/.test(query);
  const asksOverview =
    /^(?:(?:what is|what s|tell me about|about) )?(?:the )?(?:equinox|equniox)(?: 2(?: 0)?)?$/.test(
      query
    );

  const details: string[] = [];
  if (isEquinox && asksOverview) {
    details.push(
      "**The Equinox 2.0** is a two-day E-Summit hosted by the Centre for Innovation & Entrepreneurship (CIE) at MLR Institute of Technology, Hyderabad. It brings students together for startup showcases, business competitions, and networking across 10 sub-events."
    );
  }
  if (isEquinox && asksDate) {
    details.push(
      "The Equinox 2.0 materials list **30–31 October**. They do not specify a year or a session-by-session timetable."
    );
  }
  if (isEquinox && asksVenue) {
    details.push(
      "The listed venue is **MLR Institute of Technology, Hyderabad**, on Dundigal Police Station Road."
    );
  }
  if (isEquinox && asksList) {
    details.push(
      `The Equinox 2.0 lists 10 sub-events: ${subEvents.join(", ")}.`
    );
  }

  return {
    status: details.length ? "success" : "out_of_scope",
    conversation_id: conversationId ?? crypto.randomUUID(),
    answer: details.length
      ? details.join("\n\n")
      : isEquinox
        ? "I can share the Equinox 2.0 overview, dates, venue, and event list. For other details, check the official event listing."
        : "I can help with published campus events. Try an event’s name or ask what’s coming up.",
    suggestions: isEquinox
      ? [
          "What is Equinox 2.0?",
          "When and where is Equinox?",
          "What events are at Equinox?",
        ]
      : [
          "What events are coming up?",
          "Show recent events",
          "What is Equinox 2.0?",
        ],
    events: [],
    sources: [{ title: "Browse all EMS events", url: "/events" }],
  };
}
