import { describe, it, expect, vi, afterEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { getMyRole, getSessionUser } from "@/lib/backend";
import LandingPage from "@/app/page";
import { PhoneStage } from "@/components/landing/PhoneStage";

vi.mock("next/font/google", () => ({
  Inter: () => ({ variable: "font-inter" }),
}));
vi.mock("@/lib/backend", () => ({
  getSessionUser: vi.fn(async () => null),
  getMyRole: vi.fn(async () => null),
}));

async function landing() {
  const html = renderToStaticMarkup(await LandingPage());
  return new DOMParser().parseFromString(html, "text/html");
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("Landing page", () => {
  it("offers public browsing and account links on desktop and mobile", async () => {
    const page = await landing();
    expect(getMyRole).not.toHaveBeenCalled();
    expect(page.querySelector(".lp-title")?.textContent).toBe(
      "EMS Event Management System for MLRIT"
    );
    expect(page.querySelector(".lp-cta")?.getAttribute("href")).toBe(
      "/discover"
    );
    expect(page.querySelector(".lp-sign-in")?.getAttribute("href")).toBe(
      "/login"
    );
    expect(page.querySelector(".lp-sign-up")?.getAttribute("href")).toBe(
      "/signup/student"
    );
    for (const nav of [".lp-nav", "#lp-menu"]) {
      const links = page.querySelectorAll(`${nav} a`);
      expect(Array.from(links, (link) => link.getAttribute("href"))).toEqual([
        "/events",
        "/clubs",
        "/calendar",
      ]);
    }
    expect(page.querySelectorAll(".ps-slide")).toHaveLength(10);
    expect(page.querySelector(".ps button")).toBeNull();
  });

  it.each([
    ["admin", "/admin"],
    ["faculty", "/faculty"],
    ["club", "/club"],
    ["user", "/discover"],
  ] as const)("opens the %s portal from both actions", async (role, href) => {
    vi.mocked(getSessionUser).mockResolvedValueOnce({ id: "1" });
    vi.mocked(getMyRole).mockResolvedValueOnce(role);
    const page = await landing();
    expect(page.querySelector(".lp-cta")?.getAttribute("href")).toBe(href);
    expect(page.querySelector(".lp-sign-in")?.getAttribute("href")).toBe(href);
    expect(page.querySelector(".lp-sign-up")).toBeNull();
  });

  it("keeps discovery available if the portal lookup fails", async () => {
    vi.mocked(getSessionUser).mockResolvedValueOnce({ id: "1" });
    vi.mocked(getMyRole).mockResolvedValueOnce(null); // backend unreachable
    const page = await landing();
    expect(page.querySelector(".lp-cta")?.getAttribute("href")).toBe(
      "/discover"
    );
  });

  it.each([
    [true, "Home screen"],
    [false, "Club screen"],
  ])("with reduced motion %s, the tour rests on %s", (matches, shown) => {
    vi.useFakeTimers();
    vi.stubGlobal("matchMedia", () => ({
      matches,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        disconnect() {}
      }
    );
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
    const { container } = render(
      <PhoneStage
        screens={[
          { key: "home", node: "Home screen" },
          { key: "clubs", node: "Club screen" },
        ]}
      >
        <h1>EMS</h1>
      </PhoneStage>
    );
    fireEvent.ended(container.querySelector("video")!);
    act(() => {
      vi.advanceTimersByTime(6500);
    });
    expect(container.querySelector('[data-s="on"]')).toHaveTextContent(shown);
  });
});
