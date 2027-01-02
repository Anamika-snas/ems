import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PageBackdrop } from "@/components/shell/PageBackdrop";
import { SeasonSky } from "@/components/student/SeasonSky";

let path = "/student";
vi.mock("next/navigation", () => ({ usePathname: () => path }));

function mockMedia(matching: string) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: !!matching && query.includes(matching),
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia;
}

const show = (at: string) => {
  path = at;
  const { container } = render(<PageBackdrop />);
  act(() => void vi.advanceTimersByTime(50));
  return container;
};

describe("PageBackdrop", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockMedia("");
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it.each(["/admin", "/faculty", "/faculty/iic"])(
    "gives %s the plain official sheet",
    (at) => {
      const c = show(at);
      expect(c.querySelector(".st-official")).not.toBeNull();
      expect(c.querySelector(".st-season")).toBeNull();
    }
  );

  it("gives the club workspace the calm sky", () => {
    const c = show("/club/overview");
    expect(c.querySelector<HTMLElement>(".st-season")?.dataset.calm).toBe(
      "true"
    );
    expect(c.querySelector(".st-still")).not.toBeNull();
  });

  it.each(["/clubs", "/student", "/events", "/notifications"])(
    "gives %s the full sky",
    (at) => {
      const c = show(at);
      expect(c.querySelector<HTMLElement>(".st-season")?.dataset.calm).toBe(
        "false"
      );
      expect(c.querySelector(".st-still")).not.toBeNull();
    }
  );

  it.each([
    ["/events", "true"],
    ["/clubs", "true"],
    ["/clubs/robotics", "true"],
    ["/calendar", "true"],
    ["/student", "false"],
    ["/discover", "true"],
    ["/club/overview", "false"],
  ])("has more haze where text lies right on the picture: %s", (at, full) => {
    const c = show(at);
    expect(c.querySelector<HTMLElement>(".st-season")?.dataset.full).toBe(full);
  });

  it("never brings back the old looping videos", () => {
    const c = show("/student");
    act(() => void vi.advanceTimersByTime(3000));
    expect(c.querySelector("video")).toBeNull();
  });

  it("shows the season on phones as well", () => {
    mockMedia("max-width: 760px");
    const c = show("/student");
    expect(c.querySelector(".st-still")).not.toBeNull();
    expect(c.querySelector("canvas")).toBeNull();
  });

  it("keeps the sky in a tab that was opened in the background", () => {
    // No animation frame runs in a hidden tab, but timers do.
    vi.stubGlobal("requestAnimationFrame", () => 1);
    const { container } = render(<SeasonSky />);
    act(() => void vi.advanceTimersByTime(3000));
    expect(container.querySelector(".st-still")).not.toBeNull();
  });
});
