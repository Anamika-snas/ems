import { describe, expect, it } from "vitest";
import { budgetRequestSchema } from "@/lib/admin/budget";
import { bookingSchema } from "@/lib/admin/resources";
import { adminAnnouncementSchema, eventReviewSchema } from "@/lib/api/schemas";

describe("input rules", () => {
  it("announcements need targets for targeted audiences and a sensible expiry", () => {
    const ok = { title: "Deadline", body: "Submit by Friday" };
    expect(
      adminAnnouncementSchema.safeParse({ ...ok, audience: "selected_clubs" })
        .success
    ).toBe(false);
    expect(
      adminAnnouncementSchema.safeParse({
        ...ok,
        audience: "selected_clubs",
        targets: { clubs: ["3f1c2a3e-2d0c-4f7a-9e55-1c2b3d4e5f60"] },
      }).success
    ).toBe(true);
    expect(
      adminAnnouncementSchema.safeParse({
        ...ok,
        expires_at: "2020-01-01T00:00:00+05:30",
      }).success
    ).toBe(false);
  });
  it("cancelling, rejecting or asking for changes needs a note", () => {
    expect(eventReviewSchema.safeParse({ action: "cancel" }).success).toBe(
      false
    );
    expect(
      eventReviewSchema.safeParse({
        action: "cancel",
        feedback: "Venue flooded",
      }).success
    ).toBe(true);
    expect(
      eventReviewSchema.safeParse({ action: "request_changes", feedback: "x" })
        .success
    ).toBe(false);
    expect(eventReviewSchema.safeParse({ action: "approve" }).success).toBe(
      true
    );
  });
  it("budget requests need a positive amount and https documents", () => {
    const base = {
      semester: "odd-2026",
      category: "food",
      description: "Snacks for 200",
    };
    expect(
      budgetRequestSchema.safeParse({ ...base, amount_requested: 0 }).success
    ).toBe(false);
    expect(
      budgetRequestSchema.safeParse({ ...base, amount_requested: 5000 }).success
    ).toBe(true);
    expect(
      budgetRequestSchema.safeParse({
        ...base,
        amount_requested: 5000,
        documents: [{ url: "http://x.com/a.pdf", name: "q" }],
      }).success
    ).toBe(false);
    expect(
      budgetRequestSchema.safeParse({
        ...base,
        semester: "2026",
        amount_requested: 5,
      }).success
    ).toBe(false);
  });
  it("bookings must end after they start and last at most a week", () => {
    const r = {
      resource_id: "3f1c2a3e-2d0c-4f7a-9e55-1c2b3d4e5f60",
      purpose: "Hackathon",
    };
    expect(
      bookingSchema.safeParse({
        ...r,
        starts_at: "2026-12-20T10:00:00+05:30",
        ends_at: "2026-12-20T09:00:00+05:30",
      }).success
    ).toBe(false);
    expect(
      bookingSchema.safeParse({
        ...r,
        starts_at: "2026-12-20T10:00:00+05:30",
        ends_at: "2026-12-30T10:00:00+05:30",
      }).success
    ).toBe(false);
    expect(
      bookingSchema.safeParse({
        ...r,
        starts_at: "2026-12-20T10:00:00+05:30",
        ends_at: "2026-12-20T18:00:00+05:30",
      }).success
    ).toBe(true);
  });
});
