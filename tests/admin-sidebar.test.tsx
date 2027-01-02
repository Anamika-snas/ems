import { render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AdminSidebar } from "@/components/admin/AdminSidebar";
import { ADMIN_TABS } from "@/lib/admin/nav";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin",
  useSearchParams: () => new URLSearchParams("tab=budget"),
}));
vi.mock("next-auth/react", () => ({ signOut: vi.fn() }));
vi.mock("@/components/admin/kit", () => ({
  useApi: () => ({
    data: { queues: { budgets: 2, bookings: 1, events: null } },
  }),
}));

it("links every section once, opens the current group and counts its work", () => {
  const { container } = render(<AdminSidebar />);
  for (const t of ADMIN_TABS)
    expect(
      container.querySelectorAll(`a[href="/admin?tab=${t.tab}"]`)
    ).toHaveLength(1);
  const open = container.querySelectorAll("details[open]");
  expect(open).toHaveLength(1);
  expect(open[0].querySelector("summary")?.textContent).toBe(
    "Operations3 waiting"
  );
  expect(container.querySelectorAll("[aria-current=page]")).toHaveLength(1);
});
