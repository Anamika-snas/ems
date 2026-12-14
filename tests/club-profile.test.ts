import { describe, expect, it } from "vitest";
import { normalizeClubPage, sortTeam } from "@/lib/clubs/page-settings";
import { personKey, positionLabel } from "@/lib/certificates";
import { toSheet } from "@/lib/certificates-view";

describe("club profile fields", () => {
  it("keeps known category, valid year and trims lists", () => {
    const p = normalizeClubPage({
      category: "Technical",
      established: "2018",
      president: "  Asha  ",
      objectives: ["Teach", "", 42, "Build"],
    });
    expect(p.category).toBe("Technical");
    expect(p.established).toBe("2018");
    expect(p.president).toBe("Asha");
    expect(p.objectives).toEqual(["Teach", "Build"]);
  });

  it("drops unknown category and impossible years", () => {
    expect(normalizeClubPage({ category: "Gaming" }).category).toBe("");
    expect(normalizeClubPage({ established: "1700" }).established).toBe("");
    expect(normalizeClubPage({ established: "3000" }).established).toBe("");
    expect(normalizeClubPage({ established: "20x8" }).established).toBe("");
  });

  it("cleans team members and falls back to General Member", () => {
    const p = normalizeClubPage({
      team: [
        { name: "Ravi", position: "Overlord", photo: "javascript:alert(1)" },
        { name: "", position: "President" },
        "junk",
      ],
    });
    expect(p.team).toHaveLength(1);
    expect(p.team[0].position).toBe("General Member");
    expect(p.team[0].photo).toBe("");
  });

  it("sorts team by position then name", () => {
    const base = { department: "", year: "", photo: "" };
    const t = sortTeam([
      { ...base, name: "Zed", position: "General Member" },
      { ...base, name: "Bea", position: "President" },
      { ...base, name: "Al", position: "General Member" },
      { ...base, name: "Dr. K", position: "Faculty Coordinator" },
    ]);
    expect(t.map((m) => m.name)).toEqual(["Dr. K", "Bea", "Al", "Zed"]);
  });

  it("validates achievements", () => {
    const p = normalizeClubPage({
      achievements: [
        { title: "SIH winners", kind: "competition", date: "2025-09" },
        { title: "Bad", kind: "nope", date: "2025-13" },
        { title: "" },
      ],
    });
    expect(p.achievements).toHaveLength(2);
    expect(p.achievements[0]).toMatchObject({
      kind: "competition",
      date: "2025-09",
    });
    expect(p.achievements[1]).toMatchObject({ kind: "award", date: "" });
  });
});

describe("certificate helpers", () => {
  it("labels positions", () => {
    expect(positionLabel("1")).toBe("1st place");
    expect(positionLabel("2")).toBe("2nd place");
    expect(positionLabel("3")).toBe("3rd place");
    expect(positionLabel("11")).toBe("11th place");
    expect(positionLabel("22")).toBe("22nd place");
    expect(positionLabel("Runner-up")).toBe("Runner-up");
    expect(positionLabel(null)).toBe("");
  });

  it("keys people by roll number, else name", () => {
    expect(personKey("24R21A05HG", "X")).toBe("24r21a05hg");
    expect(personKey(null, " Asha K ")).toBe("asha k");
  });

  it("maps joined rows (object or array relations) to a sheet", () => {
    const row = {
      id: "1",
      participant_name: "Asha",
      roll_no: null,
      kind: "winner" as const,
      position: "1",
      template: "modern" as const,
      serial: "EMS-2026-ABC",
      issued_at: null,
    };
    const a = toSheet({
      ...row,
      events: { name: "Hack", start_datetime: "2026-01-01" },
      clubs: [{ name: "CIE" }],
    });
    expect(a).toMatchObject({ event_name: "Hack", club_name: "CIE" });
    const b = toSheet({ ...row, events: null, clubs: null });
    expect(b).toMatchObject({ event_name: "Event", club_name: null });
  });
});
