/**
 * lib/clubs/page-settings.ts
 *
 * What a club shows on its public page (/clubs/<name>), stored in
 * clubs.page (jsonb). Everything read from the database or typed in the
 * editor goes through normalizeClubPage, so the page never trusts raw data:
 * unknown keys are dropped, text is trimmed and capped, links must be http(s)
 * and blocks are checked against the catalogue below.
 *
 * Layout is a list of blocks. Each block sits in the main column or the
 * sidebar; its place in the list is its order within that area. Built-in
 * blocks (About, Gallery, Events…) can appear once; custom blocks (Text,
 * Image, Button, Quote, Video) as often as the club likes.
 */

export type Area = "main" | "side";

export type FieldKind = "text" | "textarea" | "url" | "image";
export type BlockField = {
  key: string;
  label: string;
  kind: FieldKind;
  max: number;
  placeholder?: string;
};

export const BLOCKS = {
  about: {
    label: "About",
    hint: "Your about text",
    single: true,
    area: "main",
    fields: [],
  },
  highlights: {
    label: "Highlights",
    hint: "Short facts as chips",
    single: true,
    area: "main",
    fields: [],
  },
  gallery: {
    label: "Photo gallery",
    hint: "Your gallery photos",
    single: true,
    area: "main",
    fields: [],
  },
  events: {
    label: "All events",
    hint: "Every event you posted",
    single: true,
    area: "main",
    fields: [],
  },
  upcoming: {
    label: "Coming up",
    hint: "Next events only",
    single: true,
    area: "side",
    fields: [],
  },
  stats: {
    label: "Stats",
    hint: "Event and upcoming counts",
    single: true,
    area: "side",
    fields: [],
  },
  past: {
    label: "Past events",
    hint: "Events you ran before EMS",
    single: true,
    area: "main",
    fields: [],
  },
  coordinator: {
    label: "Faculty coordinator",
    hint: "From your profile",
    single: true,
    area: "main",
    fields: [],
  },
  links: {
    label: "Links",
    hint: "Website and socials",
    single: true,
    area: "side",
    fields: [],
  },
  text: {
    label: "Text",
    hint: "A heading and a paragraph",
    single: false,
    area: "main",
    fields: [
      {
        key: "title",
        label: "Heading",
        kind: "text",
        max: 80,
        placeholder: "e.g. What we do",
      },
      { key: "body", label: "Text", kind: "textarea", max: 2000 },
    ],
  },
  image: {
    label: "Image",
    hint: "One big picture",
    single: false,
    area: "main",
    fields: [
      { key: "url", label: "Image", kind: "image", max: 300 },
      { key: "caption", label: "Caption", kind: "text", max: 120 },
    ],
  },
  button: {
    label: "Button",
    hint: "A link button (join form…)",
    single: false,
    area: "side",
    fields: [
      {
        key: "label",
        label: "Button text",
        kind: "text",
        max: 40,
        placeholder: "e.g. Join the club",
      },
      {
        key: "href",
        label: "Link",
        kind: "url",
        max: 300,
        placeholder: "forms.gle/…",
      },
    ],
  },
  quote: {
    label: "Quote",
    hint: "A quote or testimonial",
    single: false,
    area: "main",
    fields: [
      { key: "text", label: "Quote", kind: "textarea", max: 400 },
      { key: "by", label: "Said by", kind: "text", max: 80 },
    ],
  },
  video: {
    label: "YouTube video",
    hint: "Embed a YouTube video",
    single: false,
    area: "main",
    fields: [
      {
        key: "url",
        label: "YouTube link",
        kind: "url",
        max: 300,
        placeholder: "youtube.com/watch?v=…",
      },
      { key: "title", label: "Title", kind: "text", max: 80 },
    ],
  },
} as const satisfies Record<
  string,
  {
    label: string;
    hint: string;
    single: boolean;
    area: Area;
    fields: readonly BlockField[];
  }
>;

export type BlockType = keyof typeof BLOCKS;
export const BLOCK_TYPES = Object.keys(BLOCKS) as BlockType[];

export type Block = {
  id: string;
  type: BlockType;
  area: Area;
  visible: boolean;
  /** Only for custom blocks: their fields (see BLOCKS[type].fields). */
  data: Record<string, string>;
};

export type GalleryPhoto = { url: string; caption: string };
/** An event the club ran before using EMS, added by hand. */
export type PastEvent = {
  title: string;
  /** "YYYY-MM" (from a month picker) or "". */
  date: string;
  image: string;
  description: string;
  link: string;
};
export type ClubLinks = {
  website: string;
  instagram: string;
  linkedin: string;
  email: string;
};

/** Club directory categories. */
export const CLUB_CATEGORIES = [
  "Technical",
  "Cultural",
  "Sports",
  "Literary",
  "Entrepreneurship",
  "Social Service",
  "Arts & Photography",
  "Other",
] as const;
export type ClubCategory = (typeof CLUB_CATEGORIES)[number];

/** Core team positions, in the order the team is listed. */
export const TEAM_POSITIONS = [
  "Faculty Coordinator",
  "President",
  "Vice President",
  "Secretary",
  "Technical Lead",
  "Event Coordinator",
  "Marketing Lead",
  "Design Lead",
  "General Member",
] as const;
export type TeamPosition = (typeof TEAM_POSITIONS)[number];

export type TeamMember = {
  name: string;
  position: TeamPosition;
  department: string;
  /** Academic year, e.g. "3rd year"; "" for faculty. */
  year: string;
  photo: string;
};

export const ACHIEVEMENT_KINDS = [
  { value: "award", label: "Award" },
  { value: "competition", label: "Competition win" },
  { value: "recognition", label: "Recognition" },
  { value: "milestone", label: "Milestone" },
] as const;
export type AchievementKind = (typeof ACHIEVEMENT_KINDS)[number]["value"];

export type Achievement = {
  title: string;
  kind: AchievementKind;
  /** "YYYY-MM" or "". */
  date: string;
  description: string;
  image: string;
};

export type ClubPageSettings = {
  /** "" until the club picks one; shown as "Other" in the directory. */
  category: ClubCategory | "";
  /** Four-digit year or "". */
  established: string;
  president: string;
  objectives: string[];
  team: TeamMember[];
  achievements: Achievement[];
  tagline: string;
  cover_url: string;
  accent: string;
  /** Short facts shown as chips: "Founded 2019", "120+ members"… */
  highlights: string[];
  gallery: GalleryPhoto[];
  past_events: PastEvent[];
  links: ClubLinks;
  blocks: Block[];
};

/** Accent colours a club can pick (hex). The first is the default. */
export const ACCENTS = [
  { name: "Violet", hex: "#b06cff" },
  { name: "Blue", hex: "#4f8cff" },
  { name: "Teal", hex: "#14b8a6" },
  { name: "Green", hex: "#22c55e" },
  { name: "Amber", hex: "#f59e0b" },
  { name: "Rose", hex: "#f43f5e" },
] as const;

export const LIMITS = {
  tagline: 120,
  caption: 120,
  highlight: 40,
  highlights: 6,
  gallery: 12,
  link: 300,
  blocks: 30,
  pastEvents: 24,
  pastTitle: 100,
  pastDescription: 500,
  person: 80,
  department: 80,
  year: 20,
  objectives: 8,
  objective: 200,
  team: 40,
  achievements: 30,
  achievementTitle: 120,
  achievementDescription: 600,
} as const;

const DEFAULT_LAYOUT: [BlockType, Area][] = [
  ["about", "main"],
  ["highlights", "main"],
  ["gallery", "main"],
  ["events", "main"],
  ["past", "main"],
  ["coordinator", "main"],
  ["stats", "side"],
  ["links", "side"],
  ["upcoming", "side"],
];

const blank = (type: BlockType): Record<string, string> =>
  Object.fromEntries(BLOCKS[type].fields.map((f) => [f.key, ""]));

export function defaultBlocks(): Block[] {
  return DEFAULT_LAYOUT.map(([type, area]) => ({
    id: type,
    type,
    area,
    visible: true,
    data: blank(type),
  }));
}

export function defaultClubPage(): ClubPageSettings {
  return {
    category: "",
    established: "",
    president: "",
    objectives: [],
    team: [],
    achievements: [],
    tagline: "",
    cover_url: "",
    accent: ACCENTS[0].hex,
    highlights: [],
    gallery: [],
    past_events: [],
    links: { website: "", instagram: "", linkedin: "", email: "" },
    blocks: defaultBlocks(),
  };
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const str = (v: unknown, max: number) =>
  typeof v === "string" ? v.trim().slice(0, max) : "";

/** http(s) URLs and site-relative paths only; anything else becomes "". */
export function safeUrl(v: unknown): string {
  const s = str(v, LIMITS.link);
  if (!s) return "";
  if (s.startsWith("/") && !s.startsWith("//")) return s;
  try {
    const u = new URL(s);
    return u.protocol === "https:" || u.protocol === "http:" ? u.href : "";
  } catch {
    return "";
  }
}

/** Accepts "instagram.com/x" or "https://…"; adds https:// when missing. */
export function normalizeLink(v: unknown): string {
  const s = str(v, LIMITS.link);
  if (!s) return "";
  return safeUrl(/^[a-z]+:/i.test(s) ? s : `https://${s}`);
}

const safeEmail = (v: unknown) => {
  const s = str(v, 120).toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : "";
};

/** The video id from a YouTube watch/share/shorts/embed link, else null. */
export function youtubeId(url: string): string | null {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\.|^m\./, "");
    let id: string | null = null;
    if (host === "youtu.be") id = u.pathname.slice(1);
    else if (host === "youtube.com" || host === "youtube-nocookie.com") {
      id =
        u.searchParams.get("v") ??
        u.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1] ??
        null;
    }
    return id && /^[\w-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

/** Cleans one custom block's fields (typed text is kept while editing). */
function cleanData(
  type: BlockType,
  raw: unknown,
  strict: boolean
): Record<string, string> {
  const d = isObj(raw) ? raw : {};
  const out: Record<string, string> = {};
  for (const f of BLOCKS[type].fields as readonly BlockField[]) {
    const v = d[f.key];
    if (!strict) {
      out[f.key] = typeof v === "string" ? v.slice(0, f.max) : "";
    } else if (f.kind === "url") {
      out[f.key] = normalizeLink(v);
    } else if (f.kind === "image") {
      out[f.key] = safeUrl(v);
    } else {
      out[f.key] = str(v, f.max);
    }
  }
  return out;
}

const ID_RE = /^[a-z0-9-]{1,40}$/;

/**
 * Checks a block list. `strict` (on save and on read) also cleans links;
 * while editing it only caps lengths so half-typed links aren't wiped.
 */
export function normalizeBlocks(raw: unknown, strict = true): Block[] {
  if (!Array.isArray(raw)) return defaultBlocks();
  const out: Block[] = [];
  const ids = new Set<string>();
  const singles = new Set<BlockType>();
  for (const b of raw) {
    if (out.length >= LIMITS.blocks) break;
    if (!isObj(b) || typeof b.type !== "string" || !(b.type in BLOCKS))
      continue;
    const type = b.type as BlockType;
    if (BLOCKS[type].single) {
      if (singles.has(type)) continue;
      singles.add(type);
    }
    let id = typeof b.id === "string" && ID_RE.test(b.id) ? b.id : "";
    if (!id || ids.has(id)) {
      let n = out.length;
      do id = `${type}-${n++}`;
      while (ids.has(id));
    }
    ids.add(id);
    out.push({
      id,
      type,
      area: b.area === "side" ? "side" : "main",
      visible: b.visible !== false,
      data: cleanData(type, b.data, strict),
    });
  }
  return out;
}

/** Old saved pages had `sections` (main column only): turn them into blocks. */
function fromSections(raw: unknown[]): Block[] {
  const main = raw
    .filter(isObj)
    .filter((s) => typeof s.id === "string" && s.id in BLOCKS)
    .map((s) => ({ type: s.id, area: "main", visible: s.visible !== false }));
  const side = defaultBlocks().filter((b) => b.area === "side");
  return normalizeBlocks([...main, ...side]);
}

export function normalizeClubPage(
  raw: unknown,
  strict = true
): ClubPageSettings {
  const base = defaultClubPage();
  if (!isObj(raw)) return base;

  const accent =
    typeof raw.accent === "string" && /^#[0-9a-f]{6}$/i.test(raw.accent)
      ? raw.accent.toLowerCase()
      : base.accent;

  const highlights = Array.isArray(raw.highlights)
    ? raw.highlights
        .map((h) => str(h, LIMITS.highlight))
        .filter(Boolean)
        .slice(0, LIMITS.highlights)
    : [];

  const gallery = Array.isArray(raw.gallery)
    ? raw.gallery
        .filter(isObj)
        .map((p) => ({
          url: safeUrl(p.url),
          caption: str(p.caption, LIMITS.caption),
        }))
        .filter((p) => p.url)
        .slice(0, LIMITS.gallery)
    : [];

  const past_events = Array.isArray(raw.past_events)
    ? raw.past_events
        .filter(isObj)
        .map((e) => ({
          title: str(e.title, LIMITS.pastTitle),
          date:
            typeof e.date === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(e.date)
              ? e.date
              : "",
          image: safeUrl(e.image),
          description: str(e.description, LIMITS.pastDescription),
          link: normalizeLink(e.link),
        }))
        .filter((e) => e.title)
        .slice(0, LIMITS.pastEvents)
    : [];

  const l = isObj(raw.links) ? raw.links : {};
  const links: ClubLinks = {
    website: normalizeLink(l.website),
    instagram: normalizeLink(l.instagram),
    linkedin: normalizeLink(l.linkedin),
    email: safeEmail(l.email),
  };

  const blocks = Array.isArray(raw.blocks)
    ? normalizeBlocks(raw.blocks, strict)
    : Array.isArray(raw.sections)
      ? fromSections(raw.sections)
      : base.blocks;

  const category = (CLUB_CATEGORIES as readonly string[]).includes(
    raw.category as string
  )
    ? (raw.category as ClubCategory)
    : "";

  const thisYear = new Date().getFullYear();
  const est = str(raw.established, 4);
  const established =
    /^\d{4}$/.test(est) && +est >= 1950 && +est <= thisYear ? est : "";

  const objectives = Array.isArray(raw.objectives)
    ? raw.objectives
        .map((o) => str(o, LIMITS.objective))
        .filter(Boolean)
        .slice(0, LIMITS.objectives)
    : [];

  const team = Array.isArray(raw.team)
    ? raw.team
        .filter(isObj)
        .map((m) => ({
          name: str(m.name, LIMITS.person),
          position: (TEAM_POSITIONS as readonly string[]).includes(
            m.position as string
          )
            ? (m.position as TeamPosition)
            : "General Member",
          department: str(m.department, LIMITS.department),
          year: str(m.year, LIMITS.year),
          photo: safeUrl(m.photo),
        }))
        .filter((m) => m.name)
        .slice(0, LIMITS.team)
    : [];

  const kinds = ACHIEVEMENT_KINDS.map((k) => k.value) as string[];
  const achievements = Array.isArray(raw.achievements)
    ? raw.achievements
        .filter(isObj)
        .map((a) => ({
          title: str(a.title, LIMITS.achievementTitle),
          kind: kinds.includes(a.kind as string)
            ? (a.kind as AchievementKind)
            : "award",
          date:
            typeof a.date === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(a.date)
              ? a.date
              : "",
          description: str(a.description, LIMITS.achievementDescription),
          image: safeUrl(a.image),
        }))
        .filter((a) => a.title)
        .slice(0, LIMITS.achievements)
    : [];

  return {
    category,
    established,
    president: str(raw.president, LIMITS.person),
    objectives,
    team,
    achievements,
    tagline: str(raw.tagline, LIMITS.tagline),
    cover_url: safeUrl(raw.cover_url),
    accent,
    highlights,
    gallery,
    past_events,
    links,
    blocks,
  };
}

// ── Editing helpers (pure, so the editor and tests share them) ─────────────

/** Can another block of this type be added? */
export function canAdd(blocks: Block[], type: BlockType): boolean {
  if (blocks.length >= LIMITS.blocks) return false;
  return !BLOCKS[type].single || !blocks.some((b) => b.type === type);
}

/** Adds a block at the end of `area` (default: the type's usual area). */
export function addBlock(
  blocks: Block[],
  type: BlockType,
  area: Area = BLOCKS[type].area,
  makeId: () => string = () => Math.random().toString(36).slice(2, 8)
): Block[] {
  if (!canAdd(blocks, type)) return blocks;
  const taken = new Set(blocks.map((b) => b.id));
  let id = BLOCKS[type].single ? type : `${type}-${makeId()}`;
  while (taken.has(id)) id = `${type}-${makeId()}`;
  return [...blocks, { id, type, area, visible: true, data: blank(type) }];
}

export const removeBlock = (blocks: Block[], id: string) =>
  blocks.filter((b) => b.id !== id);

export const updateBlock = (
  blocks: Block[],
  id: string,
  patch: Partial<Omit<Block, "id" | "type">>
) => blocks.map((b) => (b.id === id ? { ...b, ...patch } : b));

/** Moves a block up (-1) or down (+1) among the blocks of its own area. */
export function moveBlock(blocks: Block[], id: string, delta: -1 | 1): Block[] {
  const i = blocks.findIndex((b) => b.id === id);
  if (i === -1) return blocks;
  const area = blocks[i].area;
  let j = i + delta;
  while (j >= 0 && j < blocks.length && blocks[j].area !== area) j += delta;
  if (j < 0 || j >= blocks.length) return blocks;
  const next = blocks.slice();
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

/** Sends a block to the other area, at the end of it. */
export function setArea(blocks: Block[], id: string, area: Area): Block[] {
  const b = blocks.find((x) => x.id === id);
  if (!b || b.area === area) return blocks;
  return [...blocks.filter((x) => x.id !== id), { ...b, area }];
}

/** Replaces one area's order (from drag and drop), keeping the other area. */
export function reorderArea(
  blocks: Block[],
  area: Area,
  ordered: Block[]
): Block[] {
  const others = blocks.filter((b) => b.area !== area);
  return area === "main" ? [...ordered, ...others] : [...others, ...ordered];
}

/**
 * Drag and drop: puts block `id` into `area`, just before block `beforeId`
 * (null = at the end of that area). Dropping a block on itself does nothing.
 */
export function moveTo(
  blocks: Block[],
  id: string,
  area: Area,
  beforeId: string | null
): Block[] {
  const b = blocks.find((x) => x.id === id);
  if (!b || id === beforeId) return blocks;
  const rest = blocks.filter((x) => x.id !== id);
  const moved = { ...b, area };
  let at = beforeId ? rest.findIndex((x) => x.id === beforeId) : -1;
  if (at === -1) {
    // End of the area: after its last block (or at the end of the list).
    let last = -1;
    rest.forEach((x, i) => x.area === area && (last = i));
    at = last === -1 ? rest.length : last + 1;
  }
  const next = [...rest.slice(0, at), moved, ...rest.slice(at)];
  const same = b.area === area && next.every((x, i) => x.id === blocks[i].id);
  return same ? blocks : next;
}

export function emptyPastEvent(): PastEvent {
  return { title: "", date: "", image: "", description: "", link: "" };
}

/** "2024-03" → "Mar 2024" (en-IN); anything else → "". */
export function formatPastDate(d: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(d);
  if (!m) return "";
  return new Date(Number(m[1]), Number(m[2]) - 1, 1).toLocaleDateString(
    "en-IN",
    { month: "short", year: "numeric" }
  );
}

/** Core team in display order (by position, then name). */
export function sortTeam(team: TeamMember[]): TeamMember[] {
  const rank = (p: TeamPosition) => TEAM_POSITIONS.indexOf(p);
  return [...team].sort(
    (a, b) =>
      rank(a.position) - rank(b.position) || a.name.localeCompare(b.name)
  );
}

// ── Ready-made layouts ─────────────────────────────────────────────────────

export type LayoutPreset = {
  id: string;
  name: string;
  hint: string;
  main: BlockType[];
  side: BlockType[];
};

/** One-click layouts. They arrange the built-in blocks; custom blocks stay. */
export const LAYOUT_PRESETS: LayoutPreset[] = [
  {
    id: "classic",
    name: "Classic",
    hint: "About first, events below, links on the side",
    main: ["about", "highlights", "gallery", "events", "past", "coordinator"],
    side: ["stats", "links", "upcoming"],
  },
  {
    id: "gallery",
    name: "Photos first",
    hint: "Big gallery on top, for clubs with great pictures",
    main: ["gallery", "about", "events", "past"],
    side: ["highlights", "stats", "links", "upcoming", "coordinator"],
  },
  {
    id: "events",
    name: "Events first",
    hint: "Your events up front, story after",
    main: ["events", "past", "gallery", "about"],
    side: ["upcoming", "stats", "highlights", "links", "coordinator"],
  },
  {
    id: "story",
    name: "Our story",
    hint: "About, highlights and past events tell your journey",
    main: ["about", "highlights", "past", "gallery", "events"],
    side: ["links", "coordinator", "stats", "upcoming"],
  },
  {
    id: "simple",
    name: "One column",
    hint: "Everything in one long column, sidebar kept short",
    main: [
      "about",
      "highlights",
      "gallery",
      "events",
      "past",
      "coordinator",
      "links",
    ],
    side: ["stats"],
  },
];

/**
 * Lays out the built-in blocks as the preset says (creating any that are
 * missing, hiding the ones it leaves out). Custom blocks keep their column
 * and go after the preset's blocks there.
 */
export function applyPreset(blocks: Block[], preset: LayoutPreset): Block[] {
  const byType = new Map(
    blocks.filter((b) => BLOCKS[b.type].single).map((b) => [b.type, b])
  );
  const place = (type: BlockType, area: Area): Block => {
    const b = byType.get(type);
    byType.delete(type);
    return b
      ? { ...b, area, visible: true }
      : { id: type, type, area, visible: true, data: blank(type) };
  };
  const main = preset.main.map((t) => place(t, "main"));
  const side = preset.side.map((t) => place(t, "side"));
  const leftover = [...byType.values()].map((b) => ({ ...b, visible: false }));
  const custom = blocks.filter((b) => !BLOCKS[b.type].single);
  return [
    ...main,
    ...custom.filter((b) => b.area === "main"),
    ...leftover.filter((b) => b.area === "main"),
    ...side,
    ...custom.filter((b) => b.area === "side"),
    ...leftover.filter((b) => b.area === "side"),
  ].slice(0, LIMITS.blocks);
}

/** The preset whose arrangement the page still matches, if any. */
export function matchPreset(blocks: Block[]): string | null {
  const order = (a: Area) =>
    blocks
      .filter((b) => b.area === a && b.visible && BLOCKS[b.type].single)
      .map((b) => b.type)
      .join(",");
  const main = order("main");
  const side = order("side");
  return (
    LAYOUT_PRESETS.find(
      (p) => p.main.join(",") === main && p.side.join(",") === side
    )?.id ?? null
  );
}
