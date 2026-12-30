import { describe, it, expect } from "vitest";
import { adminCreateEventSchema } from "@/lib/api/schemas";

describe("admin event go-live field", () => {
  const base = {
    name: "Hack Night",
    start_datetime: "2026-12-20T10:00:00.000Z",
    end_datetime: "2026-12-20T18:00:00.000Z",
  };
  it("accepts a go-live time or null, rejects junk", () => {
    expect(
      adminCreateEventSchema.safeParse({
        ...base,
        publish_at: "2026-12-10T09:00:00.000Z",
      }).success
    ).toBe(true);
    expect(
      adminCreateEventSchema.safeParse({ ...base, publish_at: null }).success
    ).toBe(true);
    expect(
      adminCreateEventSchema.safeParse({ ...base, publish_at: "next week" })
        .success
    ).toBe(false);
  });
});
