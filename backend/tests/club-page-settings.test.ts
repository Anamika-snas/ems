import { describe, expect, it } from "vitest";
import {
  ACCENTS,
  LIMITS,
  addBlock,
  applyPreset,
  LAYOUT_PRESETS,
  matchPreset,
  updateBlock,
  canAdd,
  defaultBlocks,
  formatPastDate,
  moveBlock,
  moveTo,
  normalizeBlocks,
  normalizeClubPage,
  normalizeLink,
  reorderArea,
  setArea,
  youtubeId,
} from "@/lib/clubs/page-settings";
import { ownsClubStoragePath } from "@/lib/api/club-storage-path";

const ids = (b: { id: string }[]) => b.map((x) => x.id);

describe("normalizeClubPage", () => {
  it("gives defaults for empty or junk input", () => {
    for (const raw of [null, undefined, "x", [], {}]) {
      const p = normalizeClubPage(raw);
      expect(p.accent).toBe(ACCENTS[0].hex);
      expect(ids(p.blocks)).toEqual(ids(defaultBlocks()));
      expect(p.gallery).toEqual([]);
    }
  });

  it("drops unsafe urls and caps lists", () => {
    const p = normalizeClubPage({
      cover_url: "javascript:alert(1)",
      gallery: [
        { url: "https://x.supabase.co/a.jpg", caption: " Hi " },
        { url: "data:image/png;base64,AAA" },
        ...Array.from({ length: 20 }, (_, i) => ({
          url: `https://x.in/${i}.jpg`,
        })),
      ],
      highlights: Array.from({ length: 10 }, (_, i) => `H${i}`),
      links: { website: "club.in", instagram: "javascript:x", email: "bad" },
      accent: "red",
    });
    expect(p.cover_url).toBe("");
    expect(p.gallery).toHaveLength(LIMITS.gallery);
    expect(p.gallery[0]).toEqual({
      url: "https://x.supabase.co/a.jpg",
      caption: "Hi",
    });
    expect(p.highlights).toHaveLength(LIMITS.highlights);
    expect(p.links).toEqual({
      website: "https://club.in/",
      instagram: "",
      linkedin: "",
      email: "",
    });
    expect(p.accent).toBe(ACCENTS[0].hex);
  });

  it("turns old `sections` into main-column blocks plus sidebar defaults", () => {
    const p = normalizeClubPage({
      sections: [{ id: "gallery", visible: false }, { id: "about" }],
    });
    expect(p.blocks.slice(0, 2)).toMatchObject([
      { type: "gallery", area: "main", visible: false },
      { type: "about", area: "main", visible: true },
    ]);
    expect(p.blocks.filter((b) => b.area === "side").length).toBeGreaterThan(0);
  });
});

describe("normalizeBlocks", () => {
  it("drops unknown types, duplicate singles and fixes ids", () => {
    const b = normalizeBlocks([
      { id: "about", type: "about" },
      { id: "x", type: "about" },
      { id: "BAD ID!", type: "text", data: { title: " Hi ", evil: "1" } },
      { id: "t", type: "text" },
      { id: "t", type: "text" },
      { type: "nope" },
    ]);
    expect(b.map((x) => x.type)).toEqual(["about", "text", "text", "text"]);
    expect(new Set(ids(b)).size).toBe(4);
    expect(b[1].data).toEqual({ title: "Hi", body: "" });
  });

  it("cleans links in custom blocks only when strict", () => {
    const raw = [
      { type: "button", data: { label: "Join", href: "forms.gle/x" } },
    ];
    expect(normalizeBlocks(raw)[0].data.href).toBe("https://forms.gle/x");
    expect(
      normalizeBlocks([{ type: "image", data: { url: "javascript:1" } }])[0]
        .data.url
    ).toBe("");
    expect(normalizeBlocks(raw, false)[0].data.href).toBe("forms.gle/x");
  });

  it("caps the number of blocks", () => {
    const many = Array.from({ length: 50 }, () => ({ type: "text" }));
    expect(normalizeBlocks(many)).toHaveLength(LIMITS.blocks);
  });
});

describe("editing helpers", () => {
  it("addBlock: singles once, customs many, into the chosen area", () => {
    let b = defaultBlocks();
    expect(canAdd(b, "about")).toBe(false);
    expect(addBlock(b, "about")).toBe(b);
    let n = 0;
    b = addBlock(b, "text", "side", () => `n${n++}`);
    b = addBlock(b, "text", "side", () => `n${n++}`);
    expect(b.slice(-2)).toMatchObject([
      { id: "text-n0", area: "side" },
      { id: "text-n1", area: "side" },
    ]);
  });

  it("moveBlock skips blocks of the other area", () => {
    const b = normalizeBlocks([
      { id: "a", type: "about" },
      { id: "s", type: "stats", area: "side" },
      { id: "g", type: "gallery" },
    ]);
    expect(ids(moveBlock(b, "g", -1))).toEqual(["g", "s", "a"]);
    expect(moveBlock(b, "a", -1)).toBe(b);
    expect(moveBlock(b, "s", 1)).toBe(b);
  });

  it("setArea moves to the end of the other area; reorderArea keeps the other", () => {
    const b = defaultBlocks();
    const moved = setArea(b, "about", "side");
    expect(moved[moved.length - 1]).toMatchObject({
      id: "about",
      area: "side",
    });
    const side = b.filter((x) => x.area === "side").reverse();
    const r = reorderArea(b, "side", side);
    expect(ids(r.filter((x) => x.area === "main"))).toEqual(
      ids(b.filter((x) => x.area === "main"))
    );
    expect(ids(r.filter((x) => x.area === "side"))).toEqual(ids(side));
  });
});

describe("links", () => {
  it("normalizeLink adds https and rejects other schemes", () => {
    expect(normalizeLink("instagram.com/club")).toBe(
      "https://instagram.com/club"
    );
    expect(normalizeLink("ftp://x")).toBe("");
  });

  it("youtubeId reads the usual link shapes", () => {
    const id = "dQw4w9WgXcQ";
    for (const u of [
      `https://www.youtube.com/watch?v=${id}`,
      `https://youtu.be/${id}`,
      `https://youtube.com/shorts/${id}`,
      `https://m.youtube.com/watch?v=${id}&t=3`,
    ])
      expect(youtubeId(u)).toBe(id);
    expect(youtubeId("https://evil.com/watch?v=" + id)).toBeNull();
    expect(youtubeId("nope")).toBeNull();
  });

  it("only the club itself or admin may write clubs/<id>/", () => {
    const club = { id: "c1", email: "c@x", role: "club" as const };
    expect(ownsClubStoragePath("clubs/c1/a.jpg", club)).toBe(true);
    expect(ownsClubStoragePath("clubs/c2/a.jpg", club)).toBe(false);
    expect(ownsClubStoragePath("clubs/c1/", club)).toBe(false);
    expect(
      ownsClubStoragePath("clubs/c2/a.jpg", { ...club, role: "admin" })
    ).toBe(true);
    expect(
      ownsClubStoragePath("clubs/c1/a.jpg", { ...club, role: "student" })
    ).toBe(false);
  });
});

describe("moveTo (drag and drop)", () => {
  const b = () =>
    normalizeBlocks([
      { id: "a", type: "about" },
      { id: "g", type: "gallery" },
      { id: "s", type: "stats", area: "side" },
      { id: "l", type: "links", area: "side" },
    ]);

  it("reorders inside a column", () => {
    expect(ids(moveTo(b(), "g", "main", "a"))).toEqual(["g", "a", "s", "l"]);
  });

  it("moves across columns, before a block or to the end", () => {
    const r = moveTo(b(), "a", "side", "l");
    expect(r.find((x) => x.id === "a")?.area).toBe("side");
    expect(ids(r.filter((x) => x.area === "side"))).toEqual(["s", "a", "l"]);
    const end = moveTo(b(), "s", "main", null);
    expect(ids(end.filter((x) => x.area === "main"))).toEqual(["a", "g", "s"]);
  });

  it("does nothing for a drop on itself or an unknown id", () => {
    const x = b();
    expect(moveTo(x, "a", "main", "a")).toBe(x);
    expect(moveTo(x, "zz", "main", null)).toBe(x);
    expect(moveTo(x, "a", "main", "g")).toBe(x);
  });
});

describe("past events", () => {
  it("keeps clean past events, drops untitled ones and bad values", () => {
    const p = normalizeClubPage({
      past_events: [
        {
          title: " Hackathon ",
          date: "2024-03",
          image: "javascript:1",
          link: "instagram.com/p/x",
          description: "Fun",
        },
        { title: "", date: "2023-01" },
        { title: "Old", date: "March" },
      ],
    });
    expect(p.past_events).toEqual([
      {
        title: "Hackathon",
        date: "2024-03",
        image: "",
        description: "Fun",
        link: "https://instagram.com/p/x",
      },
      { title: "Old", date: "", image: "", description: "", link: "" },
    ]);
    expect(formatPastDate("2024-03")).toMatch(/Mar.*2024/);
    expect(formatPastDate("x")).toBe("");
  });

  it("default layout has a Past events block", () => {
    expect(defaultBlocks().some((b) => b.type === "past")).toBe(true);
  });
});

describe("layout presets", () => {
  it("applyPreset arranges built-ins, keeps custom blocks, hides extras", () => {
    let b = addBlock(defaultBlocks(), "text", "side", () => "x");
    b = updateBlock(b, "text-x", { data: { title: "Hi", body: "" } });
    for (const p of LAYOUT_PRESETS) {
      const r = applyPreset(b, p);
      expect(matchPreset(r)).toBe(p.id);
      const custom = r.find((x) => x.id === "text-x");
      expect(custom).toMatchObject({ area: "side", data: { title: "Hi" } });
      expect(new Set(ids(r)).size).toBe(r.length);
      // Every built-in still exists (shown or hidden), none duplicated.
      expect(r.filter((x) => x.type === "about")).toHaveLength(1);
    }
  });

  it("default layout is Classic; a manual move breaks the match", () => {
    const b = defaultBlocks();
    expect(matchPreset(b)).toBe("classic");
    expect(matchPreset(moveBlock(b, "gallery", -1))).toBeNull();
  });
});
