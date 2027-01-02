import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { AppShell } from "@/components/shell/AppShell";
import { ThemeProvider } from "@/components/theme-provider";
import { useEventAmbience } from "@/components/student/event-ambience";

vi.mock("next/navigation", () => ({
  usePathname: () => "/events/zenith",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/components/shell/useShellRole", () => ({
  useShellRole: () => "student",
  HOME_OF: { student: "/discover" },
  PROFILE_OF: { student: "/user/profile" },
}));
vi.mock("@/components/organizer/Rail", () => ({ Rail: () => null }));
vi.mock("@/components/student/TopBar", () => ({ TopBar: () => null }));

function EventDetails() {
  useEventAmbience("zenith", ["#4934bc", "#ff2964"], true);
  return null;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.documentElement.classList.remove("dark");
});

it("paints the event sky behind the app shell only while an event is open", async () => {
  document.documentElement.classList.add("dark");
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("max-width"),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
    }
  );
  // Keep the real cloud renderer, replacing only the missing jsdom canvas.
  const paint = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    createImageData: (w: number, h: number) => ({
      data: new Uint8ClampedArray(w * h * 4),
    }),
    putImageData: paint,
  } as unknown as CanvasRenderingContext2D);

  const { container, rerender } = render(<AppShell>Events</AppShell>, {
    wrapper: ThemeProvider,
  });
  expect(container.querySelector(".st-neb")).toBeNull();
  rerender(
    <AppShell>
      <EventDetails />
    </AppShell>
  );
  await waitFor(
    () => expect(document.documentElement.dataset.ambience).toBe("on"),
    { timeout: 5000 }
  );
  expect(
    container.querySelector('.st-neb[data-on="true"] canvas')
  ).toBeInTheDocument();
  expect(paint).toHaveBeenCalled();
  rerender(<AppShell>Events</AppShell>);
  expect(document.documentElement.dataset.ambience).toBe("closing");
});
