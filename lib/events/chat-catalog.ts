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
import {
  answerEventQuestion,
  eventQuestionFields,
  normalizeEventQuery as normalize,
  type EventEvidence,
} from "./chat-event-answer";
import { liveFilter } from "./visibility";

const timezone = "Asia/Kolkata";
const dateTime = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: timezone,
});
const localDay = new Intl.DateTimeFormat("en-CA", { timeZone: timezone });
const fields =
  "id,name,description,additional_details,start_datetime,end_datetime,event_type,event_mode,theme,venue,city,category,registration_fee,registration_opens_at,registration_closes_at,eligible_years,eligible_branches,participation,team_min,team_max,rules,prizes,clubs(name)";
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
  registration_opens_at: string | null;
  eligible_years: number[] | null;
  eligible_branches: string[] | null;
  participation: string | null;
  team_min: number | null;
  team_max: number | null;
  rules: string | null;
  prizes: string | null;
};

function containsPhrase(text: string, phrase: string) {
  return Boolean(phrase) && ` ${text} `.includes(` ${phrase} `);
}

function timestamp(value?: string | null) {
  return value ? Date.parse(value) : NaN;
}

function publishedText(value?: string | null) {
  const text = value?.trim();
  return text && !/^(?:[-–—]+|none|n\/a|tbd)$/i.test(text)
    ? text.slice(0, 4000)
    : undefined;
}

function getEvidence(event: CatalogEvent): EventEvidence {
  const card = eventCard(event);
  const opens = timestamp(event.registration_opens_at);
  const closes = timestamp(event.registration_closes_at);
  const fee = event.registration_fee;
  const years = event.eligible_years?.length
    ? `Years ${event.eligible_years.join(", ")}`
    : event.eligible_years
      ? "All years"
      : undefined;
  const branches = event.eligible_branches?.length
    ? event.eligible_branches.join(", ")
    : event.eligible_branches
      ? "All branches"
      : undefined;
  const sizes = [event.team_min, event.team_max].filter((size) => size != null);
  const team =
    sizes.length && sizes.length === 2
      ? `Teams of ${sizes[0] === sizes[1] ? sizes[0] : sizes.join("–")}`
      : [
          event.team_min != null && `Minimum team size ${event.team_min}`,
          event.team_max != null && `Maximum team size ${event.team_max}`,
        ]
          .filter(Boolean)
          .join(". ");
  const participation = [
    event.participation === "individual" || event.participation === "both"
      ? "Individual participation"
      : undefined,
    team ||
      (event.participation === "team" || event.participation === "both"
        ? "Team participation"
        : undefined),
  ]
    .filter(Boolean)
    .join(". ");

  return {
    Schedule: Number.isFinite(timestamp(event.start_datetime))
      ? card.schedule
      : undefined,
    Venue:
      event.event_mode === "online" || eventLocation(event)
        ? card.venue
        : undefined,
    Fee:
      fee != null
        ? fee === 0
          ? "Free"
          : `₹${fee.toLocaleString("en-IN")}`
        : event.event_type === "free"
          ? "Free"
          : undefined,
    Registration:
      [
        Number.isFinite(opens)
          ? `Opens ${dateTime.format(opens)} IST`
          : undefined,
        Number.isFinite(closes)
          ? `Closes ${dateTime.format(closes)} IST`
          : undefined,
      ]
        .filter(Boolean)
        .join(". ") || undefined,
    Eligibility: [years, branches].filter(Boolean).join(" · ") || undefined,
    Participation: participation || undefined,
    Rules: publishedText(event.rules),
    Prizes: publishedText(event.prizes),
    Organizer: event.club?.name || undefined,
    Description: publishedText(event.description),
    "Additional details": publishedText(event.additional_details),
  };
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
      .is("archived_at", null)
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
  const hasQuestionField = eventQuestionFields.some(([, pattern]) =>
    pattern.test(text)
  );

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

  async function replyForEvent(event: CatalogEvent) {
    return reply(
      await answerEventQuestion(input.message, event.name, getEvidence(event)),
      [event],
      event.id
    );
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

  if (focus) return replyForEvent(focus);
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
              event.description,
              event.additional_details,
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

  if (!exact.length && !discovery && contextMatch && !related.length) {
    const evidenceText = normalize(
      Object.values(getEvidence(contextMatch)).filter(Boolean).join(" ")
    );
    const mentionsEvidence = topics.some(
      (word) => word.length >= 4 && containsPhrase(evidenceText, word)
    );
    const shortFollowUp = hasQuestionField && topics.length <= 2;
    if (mentionsEvidence || shortFollowUp) return replyForEvent(contextMatch);
  }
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

  if (matches.length === 1 && !discovery) return replyForEvent(matches[0]);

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
