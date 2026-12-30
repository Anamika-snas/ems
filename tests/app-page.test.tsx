import { describe, it, expect, vi, afterEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { getServerSession } from "next-auth";
import { getActor } from "@/lib/auth/actor";
import LandingPage from "@/app/page";
import { PhoneStage } from "@/components/landing/PhoneStage";

vi.mock("next/font/google", () => ({
  Inter: () => ({ variable: "font-inter" }),
}));
vi.mock("next-auth", () => ({ getServerSession: vi.fn(async () => null) }));
vi.mock("@/lib/auth/options", () => ({ authOptions: {} }));
vi.mock("@/lib/auth/actor", () => ({ getActor: vi.fn(async () => null) }));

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
    expect(getActor).not.toHaveBeenCalled();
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
    ["student", "/discover"],
  ] as const)("opens the %s portal from both actions", async (role, href) => {
    const email = "member@example.org";
    vi.mocked(getServerSession).mockResolvedValueOnce({
      user: { email },
      expires: "2030-01-01",
    });
    vi.mocked(getActor).mockResolvedValueOnce({ id: "1", role, email });
    const page = await landing();
    expect(page.querySelector(".lp-cta")?.getAttribute("href")).toBe(href);
    expect(page.querySelector(".lp-sign-in")?.getAttribute("href")).toBe(href);
    expect(page.querySelector(".lp-sign-up")).toBeNull();
  });

  it("keeps discovery available if the portal lookup fails", async () => {
    vi.mocked(getServerSession).mockResolvedValueOnce({
      user: { email: "member@example.org" },
      expires: "2030-01-01",
    });
    vi.mocked(getActor).mockRejectedValueOnce(
      new Error("Database unavailable")
    );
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
