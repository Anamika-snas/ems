import {
  fireEvent,
  render,
  screen,
  within,
  waitFor,
} from "@testing-library/react";
import { Home } from "lucide-react";
import { expect, it, vi } from "vitest";
import { Rail } from "@/components/organizer/Rail";
import { stackLabels } from "@/lib/stack-labels";

vi.mock("next/navigation", () => ({ usePathname: () => "/p6" }));
vi.mock("next-auth/react", () => ({
  signOut: vi.fn(),
  useSession: () => ({ data: null, status: "unauthenticated" }),
}));

const items = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    id: `p${i}`,
    label: `Page ${i}`,
    icon: Home,
    href: `/p${i}`,
  }));
const show = (n: number, activeId: string) =>
  render(
    <div className="og">
      <Rail items={items(n)} activeId={activeId} labels />
    </div>
  );

it("keeps a menu of five in the phone bar, without More", () => {
  const { container } = show(5, "p0");
  expect(container.querySelectorAll("[data-over]")).toHaveLength(0);
  expect(screen.queryByRole("button", { name: "More" })).toBeNull();
});

it("lists every page that is not in the phone bar in the More sheet", () => {
  const { container } = show(8, "p6");
  const over = [...container.querySelectorAll("[data-over]")];
  expect(over.map((a) => a.getAttribute("href"))).toEqual([
    "/p4",
    "/p5",
    "/p6",
    "/p7",
  ]);
  const more = screen.getByRole("button", { name: "More" });
  // The current page is behind More, so More is lit.
  expect(more.getAttribute("aria-current")).toBe("true");

  fireEvent.click(more);
  const sheet = screen.getByRole("dialog", { name: "More" });
  const links = within(sheet).getAllByRole("link");
  for (const a of over)
    expect(links.map((l) => l.getAttribute("href"))).toContain(
      a.getAttribute("href")
    );
  expect(within(sheet).getByRole("link", { name: "Page 6" })).toHaveAttribute(
    "aria-current",
    "page"
  );
});

it("gives focus back to More when the sheet closes", async () => {
  show(8, "p0");
  const more = screen.getByRole("button", { name: "More" });
  more.focus();
  fireEvent.click(more);
  const sheet = screen.getByRole("dialog", { name: "More" });
  expect(sheet.contains(document.activeElement)).toBe(true);
  fireEvent.keyDown(sheet, { key: "Escape" });
  await waitFor(() => expect(document.activeElement).toBe(more));
});

it("turns table headings into CSS strings, and skips empty ones", () => {
  expect(stackLabels(["Name", "", 'Say "hi"', null])).toEqual({
    "--h1": '"Name"',
    "--h2": "none",
    "--h3": '"Say \\"hi\\""',
    "--h4": "none",
  });
});
