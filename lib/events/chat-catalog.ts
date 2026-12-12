import "server-only";

import { createClient } from "@supabase/supabase-js";
import {
  eventBlurb,
  eventCategory,
  eventLocation,
  toDiscoverEvents,
  type DiscoverEvent,
} from "@/components/discover/types";
import { type ChatReply } from "@/lib/equinox-chat";
import { supabaseFetch } from "@/lib/supabase/resilient-fetch";
import { liveFilter } from "./visibility";

const timezone = "Asia/Kolkata";
const dateTime = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: timezone,
});
const localDay = new Intl.DateTimeFormat("en-CA", { timeZone: timezone });
const fields =
  "id,name,description,additional_details,start_datetime,end_datetime,event_type,event_mode,theme,venue,city,category,registration_fee,registration_closes_at,clubs(name)";
const pageSize = 250;
const previewSize = 6;
const filler = new Set(
  "a about all am an and any are at by can campus coming could date dates details do does ems event events find for from future get give going happen happening have how i in info information is it list me mlrit now of on ongoing please previous right s schedule show site tell the there time times to upcoming up want was web website what when where which who will with would you today tomorrow past recent latest next".split(
    " "
  )
);

const suggestions = [
  "What events are coming up?",
  "Show recent events",
  "What is Equinox 2.0?",
];

type CatalogEvent = DiscoverEvent & {
  additional_details: string | null;
  event_mode: string | null;
  registration_fee: number | null;
  registration_closes_at: string | null;
};

function normalize(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function containsPhrase(text: string, phrase: string) {
  return Boolean(phrase) && ` ${text} `.includes(` ${phrase} `);
}

function timestamp(value?: string | null) {
  return value ? Date.parse(value) : NaN;
}

function eventCard(event: CatalogEvent): ChatReply["events"][number] {
  const start = timestamp(event.start_datetime);
  const end = timestamp(event.end_datetime);
  const schedule = Number.isFinite(start)
    ? `${Number.isFinite(end) && end > start ? dateTime.formatRange(start, end) : dateTime.format(start)} IST`
    : "Time to be announced";
  const description =
    eventBlurb(event) ??
    eventBlurb({ description: event.additional_details }) ??
    "";
  const closes = timestamp(event.registration_closes_at);
  const fee = event.registration_fee;
  const registration = [
    fee === 0 || event.event_type === "free"
      ? "Free"
      : fee != null
        ? `₹${fee.toLocaleString("en-IN")}`
        : null,
    Number.isFinite(closes)
      ? `Registration closes ${dateTime.format(closes)} IST`
      : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return {
    id: event.id,
    name: event.name,
    category: [eventCategory(event), event.club?.name]
      .filter(Boolean)
      .join(" · "),
    description:
      description.length > 500
        ? `${description.slice(0, 497).trimEnd()}…`
        : description,
    schedule,
    venue:
      event.event_mode === "online"
        ? "Online"
        : eventLocation(event) || "Venue to be announced",
    registration: registration || undefined,
    href: `/events/${event.id}`,
  };
}

async function loadCatalog(now: Date) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Public catalog is not configured");

  const db = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: supabaseFetch },
  });
  const signal = AbortSignal.timeout(7000);
  const events: CatalogEvent[] = [];

  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await db
      .from("events")
      .select(fields)
      .eq("status", "approved")
      .or(liveFilter(now))
      .order("id")
      .range(offset, offset + pageSize - 1)
      .abortSignal(signal);
    if (error) throw error;
    const page = toDiscoverEvents(data) as CatalogEvent[];
    events.push(...page);
    if (page.length < pageSize) return events;
  }
}

export async function answerFromCatalog(input: {
  message: string;
  conversation_id?: string;
  event_id?: string;
  catalog_event_id?: string;
}): Promise<ChatReply | null> {
  const now = new Date();
  const text = normalize(input.message);
  const words = [
    ...new Set(text.split(" ").filter((word) => !filler.has(word))),
  ];
  const equinoxQuestion = /\bequinox\b/.test(text);
  if (
    equinoxQuestion &&
    /\b(sponsors?(?:hip)?|sub events?|recommend|contacts?)\b/.test(text)
  )
    return null;
  const daily = /\b(today|tomorrow)\b/.exec(text)?.[1];
  const past = /\b(past|recent|latest|previous)\b/.test(text);
  const upcoming = /\b(upcoming|coming up|next|future)\b/.test(text);
  const ongoing = /\b(ongoing|happening now|right now)\b/.test(text);
  const listing =
    /\b(events|workshops?|hackathons?|competitions?|fests?|seminars?)\b/.test(
      text
    );
  const discovery =
    listing ||
    /\b(what s|what is|what are) (on|happening)\b/.test(text) ||
    Boolean(daily && /\b(anything|happening|going on)\b/.test(text));
  const contextual =
    /^(when|where|what time|what date|how much|tell me more)$/.test(text) ||
    (/\b(this event|that event|the event|it|its)\b/.test(text) &&
      /\b(when|where|what|how|tell|about|start|end|venue|fee|registration|register)\b/.test(
        text
      ));

  function reply(
    answer: string,
    matches: CatalogEvent[] = [],
    focus?: string
  ): ChatReply {
    return {
      status: "success",
      conversation_id: input.conversation_id ?? crypto.randomUUID(),
      answer,
      catalog_event_id: focus,
      events: matches.slice(0, previewSize).map(eventCard),
      suggestions,
      sources: [{ title: "Browse all EMS events", url: "/events" }],
    };
  }

  let events: CatalogEvent[];
  try {
    events = await loadCatalog(now);
  } catch {
    return discovery && !equinoxQuestion
      ? reply(
          "I can’t load the EMS event catalog right now. You can try again in a moment or open the event listings."
        )
      : null;
  }

  const named = events.filter((event) =>
    containsPhrase(text, normalize(event.name))
  );
  const exact = named.filter(
    (event) =>
      !named.some(
        (other) =>
          normalize(other.name) !== normalize(event.name) &&
          containsPhrase(normalize(other.name), normalize(event.name))
      )
  );
  const current = events.find((event) => event.id === input.event_id);
  const previous = events.find((event) => event.id === input.catalog_event_id);
  const contextMatch = /\b(this|the) event\b/.test(text)
    ? (current ?? previous)
    : (previous ?? current);
  const focus =
    exact.length === 1
      ? exact[0]
      : !exact.length && contextual && !equinoxQuestion
        ? contextMatch
        : undefined;

  if (focus) {
    return reply(
      `Here are the published details for **${focus.name}**.`,
      [focus],
      focus.id
    );
  }
  if (equinoxQuestion && !exact.length) return null;

  const topics = words;
  const related = exact.length
    ? exact
    : topics.length
      ? events.filter((event) => {
          const name = normalize(event.name);
          const index = normalize(
            [
              event.name,
              eventCategory(event),
              event.theme,
              event.club?.name,
              event.venue,
            ]
              .filter(Boolean)
              .join(" ")
          );
          return (
            topics.every(
              (word) =>
                containsPhrase(index, word) ||
                (word.endsWith("s") && containsPhrase(index, word.slice(0, -1)))
            ) ||
            (topics.length === 1 &&
              topics[0].length >= 4 &&
              name.split(" ").some((part) => part.startsWith(topics[0])))
          );
        })
      : events;

  if (!discovery && !exact.length && (!topics.length || !related.length))
    return null;

  const day = daily
    ? localDay.format(
        new Date(now.getTime() + (daily === "tomorrow" ? 86400000 : 0))
      )
    : null;
  const matches = related
    .filter((event) => {
      const start = timestamp(event.start_datetime);
      const end = timestamp(event.end_datetime);
      if (day)
        return (
          Number.isFinite(start) &&
          localDay.format(start) <= day &&
          localDay.format(Number.isFinite(end) ? end : start) >= day
        );
      if (upcoming) return start >= now.getTime();
      if (past) return (Number.isFinite(end) ? end : start) < now.getTime();
      if (ongoing) return start <= now.getTime() && end >= now.getTime();
      return true;
    })
    .sort((a, b) => {
      const first = timestamp(a.start_datetime);
      const second = timestamp(b.start_datetime);
      if (!Number.isFinite(first) || !Number.isFinite(second))
        return Number(Number.isFinite(second)) - Number(Number.isFinite(first));
      return past || (!upcoming && !day) ? second - first : first - second;
    });

  if (matches.length === 1 && !discovery) {
    return reply(
      `Here are the published details for **${matches[0].name}**.`,
      matches,
      matches[0].id
    );
  }

  const timing = daily
    ? ` for ${daily}`
    : upcoming
      ? " coming up"
      : past
        ? " in the recent listings"
        : ongoing
          ? " happening right now"
          : "";
  if (!matches.length)
    return reply(
      `I couldn’t find a published EMS event matching that request${timing}.`
    );
  return reply(
    `I found **${matches.length}** published ${matches.length === 1 ? "event" : "events"}${timing}.${matches.length > previewSize ? ` Here are ${previewSize}. Try an event name for its details or open the full listings.` : ""}`,
    matches
  );
}
