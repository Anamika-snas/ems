import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const EVENT = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const REG = "33333333-3333-4333-8333-333333333333";

describe("check-in token", () => {
  beforeAll(() => {
    process.env.CHECKIN_SECRET = "test-secret";
  });

  it("round-trips for the right event", async () => {
    const { checkinToken, readCheckinToken } =
      await import("@/lib/events/checkin-token");
    const t = checkinToken(EVENT, REG);
    expect(t.startsWith("EMS1.")).toBe(true);
    expect(readCheckinToken(EVENT, t)).toBe(REG);
    expect(readCheckinToken(EVENT, `  ${t}\n`)).toBe(REG);
  });

  it("refuses other events, edits and junk", async () => {
    const { checkinToken, readCheckinToken } =
      await import("@/lib/events/checkin-token");
    const t = checkinToken(EVENT, REG);
    expect(readCheckinToken(OTHER, t)).toBeNull();
    expect(
      readCheckinToken(EVENT, t.slice(0, -1) + (t.endsWith("A") ? "B" : "A"))
    ).toBeNull();
    const forged = t.replace(REG, OTHER);
    expect(readCheckinToken(EVENT, forged)).toBeNull();
    expect(readCheckinToken(EVENT, "hello")).toBeNull();
    expect(
      readCheckinToken(EVENT, `EMS1.not-a-uuid.${t.split(".")[2]}`)
    ).toBeNull();
  });
});
