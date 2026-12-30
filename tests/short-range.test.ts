import { expect, it } from "vitest";
import { shortRange } from "@/components/organizer/format";

const now = new Date(2026, 11, 30);
const at = (y: number, m: number, d: number) =>
  new Date(y, m - 1, d, 10).toISOString();

it("leaves the year out for this year only", () => {
  expect(shortRange(null, null, now)).toBe("Date TBA");
  expect(shortRange(at(2026, 4, 2), null, now)).toBe("2 Apr");
  expect(shortRange(at(2026, 11, 28), at(2026, 11, 30), now)).toBe("28–30 Nov");
  expect(shortRange(at(2026, 11, 30), at(2026, 12, 2), now)).toBe(
    "30 Nov – 2 Dec"
  );
  expect(shortRange(at(2027, 12, 12), at(2027, 12, 27), now)).toBe(
    "12–27 Dec 2027"
  );
  expect(shortRange(at(2026, 12, 30), at(2027, 1, 2), now)).toBe(
    "30 Dec 2026 – 2 Jan 2027"
  );
});
