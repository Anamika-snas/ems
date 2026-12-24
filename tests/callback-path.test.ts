import { describe, expect, it } from "vitest";
import { callbackPath } from "@/lib/auth/callback-path";

describe("callbackPath", () => {
  it("keeps paths on this site", () => {
    expect(callbackPath("/events/1?tab=a#team")).toBe("/events/1?tab=a#team");
  });

  it("refuses other sites, however they are written", () => {
    for (const bad of [
      null,
      "",
      "https://evil.com",
      "//evil.com",
      "/\\evil.com",
      "/\t/evil.com",
      "/x/..//evil.com",
      "javascript:alert(1)",
    ])
      expect(callbackPath(bad)).toBeNull();
  });

  it("refuses the sign-in pages themselves", () => {
    expect(callbackPath("/login?callbackUrl=/login")).toBeNull();
    expect(callbackPath("/signup/student")).toBeNull();
  });
});
