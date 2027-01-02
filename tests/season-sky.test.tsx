import { existsSync, readFileSync } from "node:fs";
import { act, cleanup, render } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fileOf, LOOKS, mapOf } from "@/components/student/season/scenes";
import { FOCUS, HAZE_AT, type Haze } from "@/components/student/season/sky-gl";
import { TALL } from "@/components/student/season/stage";
import { SEASONS, seasonOf } from "@/lib/student/season";

type Message = { do: string; [key: string]: unknown };

/** Stands in for the browser's worker: remembers what it is told. */
class FakeWorker {
  static all: FakeWorker[] = [];
  told: Message[] = [];
  ended = false;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  constructor() {
    FakeWorker.all.push(this);
  }
  postMessage(message: Message) {
    this.told.push(message);
  }
  terminate() {
    this.ended = true;
  }
  /** The last message of one kind. */
  last(what: string) {
    return this.told.filter((m) => m.do === what).at(-1);
  }
  answer(data: unknown) {
    act(() => this.onmessage?.({ data }));
  }
}

/** Stands in for the browser's size watcher. */
class FakeRuler {
  static all: FakeRuler[] = [];
  watching = false;
  constructor(readonly changed: () => void) {
    FakeRuler.all.push(this);
  }
  observe() {
    this.watching = true;
  }
  disconnect() {
    this.watching = false;
  }
}

/** Media queries that match, by a part of their text. */
let matching: string[] = [];
let hidden = false;

const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const sky = (c: HTMLElement) => c.querySelector<HTMLElement>(".st-season")!;
const ghost = (c: HTMLElement) => c.querySelector<HTMLElement>(".st-ghost");
const canvas = (c: HTMLElement) => c.querySelector<HTMLElement>("canvas");
const setHidden = (value: boolean) => {
  hidden = value;
  act(() => void document.dispatchEvent(new Event("visibilitychange")));
};
const setDark = (dark: boolean) =>
  // The theme watcher is a MutationObserver: its callback is a microtask.
  act(async () => {
    document.documentElement.classList.toggle("dark", dark);
    await Promise.resolve();
  });
const setSeason = (season: string) =>
  act(() => {
    window.localStorage.setItem("ems:season", season);
    window.dispatchEvent(new Event("ems:season-pick"));
  });

describe("SeasonSky", () => {
  let SeasonSky: typeof import("@/components/student/SeasonSky").SeasonSky;
  let ambience: typeof import("@/components/student/event-ambience");

  /** On screen, engine started and its first picture up. */
  const showMoving = () => {
    const view = render(<SeasonSky />);
    wait(400);
    const worker = FakeWorker.all[0];
    worker.answer({ is: "shown", name: worker.last("show")!.name });
    wait(1000);
    return { ...view, worker };
  };

  beforeEach(async () => {
    vi.useFakeTimers();
    // The moving sky outlives a page, so every test starts from a clean one.
    vi.resetModules();
    FakeWorker.all = [];
    FakeRuler.all = [];
    matching = [];
    hidden = false;
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: matching.some((part) => query.includes(part)),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    vi.stubGlobal("Worker", FakeWorker);
    vi.stubGlobal("ResizeObserver", FakeRuler);
    vi.stubGlobal("OffscreenCanvas", class {});
    HTMLCanvasElement.prototype.transferControlToOffscreen = () =>
      ({}) as OffscreenCanvas;
    vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
    window.localStorage.setItem("ems:season", "autumn");
    document.documentElement.classList.remove("dark");
    ({ SeasonSky } = await import("@/components/student/SeasonSky"));
    ambience = await import("@/components/student/event-ambience");
  });
  afterEach(() => {
    cleanup();
    window.localStorage.clear();
    document.documentElement.classList.remove("dark");
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe("the still picture", () => {
    it("is there at once, for today's season only", () => {
      const { container } = render(<SeasonSky />);
      expect(sky(container).dataset.season).toBe("autumn");
      expect(container.querySelectorAll(".st-still")).toHaveLength(1);
      expect(container.querySelector("video")).toBeNull();
      // The engine waits until the page has had its turn.
      expect(FakeWorker.all).toHaveLength(0);
    });

    it("corrects a page that was built in another season before it is seen", () => {
      window.localStorage.clear();
      const page = document.createElement("div");
      page.innerHTML = renderToString(<SeasonSky />);
      const script = page.querySelector("script")!;
      const run = (now: string) => {
        vi.setSystemTime(new Date(now));
        sky(page).dataset.season = "out of date";
        vi.spyOn(document, "currentScript", "get").mockReturnValue(script);
        new Function(script.textContent!)();
        return sky(page).dataset.season;
      };
      for (let month = 1; month <= 12; month++) {
        const first = `2027-${String(month).padStart(2, "0")}-01T`;
        // Just before and just after midnight in India, and in the evening.
        for (const time of ["00:10:00+05:30", "23:50:00+05:30", "18:00:00Z"])
          expect(run(first + time)).toBe(seasonOf(new Date(first + time)));
      }
      expect(run("2027-02-28T18:29:00Z")).toBe("winter");
      expect(run("2027-02-28T18:31:00Z")).toBe("spring");
      expect(document.documentElement.dataset.seasonSky).toBe("");
    });

    it("has every file it asks for", () => {
      const css = readFileSync(
        "components/student/season/pictures.css",
        "utf8"
      );
      const files = new Set(css.match(/\/season\/[\w.-]+/g));
      for (const season of SEASONS)
        for (const theme of ["light", "dark"] as const) {
          const name = `${season}-${theme}` as const;
          for (const shape of ["wide", "tall"] as const)
            for (const type of ["avif", "webp"] as const)
              expect(files).toContain(fileOf(name, shape, type));
          files.add(mapOf(name));
        }
      files.add("/season/petals.webp").add("/season/leaves.webp");
      expect([...files].filter((f) => !existsSync(`public${f}`))).toEqual([]);
      // Every picture also has its small preview written into the stylesheet.
      expect(css.match(/-soft: url\("data:image\/webp;base64,/g)).toHaveLength(
        16
      );
    });

    it("has a look for every season, by day and by night", () => {
      expect(Object.keys(LOOKS)).toHaveLength(SEASONS.length * 2);
      for (const look of Object.values(LOOKS))
        // Petals and leaves are cut from a sheet of pictures, the rest is drawn.
        expect(look.bits.kind === 0).toBe(!!look.sprites);
    });

    it.each([
      ["reduced motion", "prefers-reduced-motion"],
      ["phones", "max-width: 760px"],
      ["phones held sideways", "max-height: 480px"],
      ["upright screens", "max-aspect-ratio: 5/8"],
    ])("is all there is with %s", (_, query) => {
      matching = [query];
      const { container } = render(<SeasonSky />);
      wait(3000);
      expect(container.querySelector(".st-still")).not.toBeNull();
      expect(canvas(container)).toBeNull();
      expect(FakeWorker.all).toHaveLength(0);
    });

    it("is all there is on work screens", () => {
      const { container } = render(<SeasonSky calm />);
      wait(3000);
      expect(sky(container).dataset.calm).toBe("true");
      expect(FakeWorker.all).toHaveLength(0);
    });

    it("is all there is when the browser cannot draw in a worker", () => {
      vi.stubGlobal("OffscreenCanvas", undefined);
      const { container } = render(<SeasonSky />);
      wait(3000);
      expect(container.querySelector(".st-still")).not.toBeNull();
      expect(FakeWorker.all).toHaveLength(0);
    });

    it("gives way to the next one without a hard cut", async () => {
      matching = ["max-width: 760px"];
      const arrive: (() => void)[] = [];
      HTMLImageElement.prototype.decode = () =>
        new Promise<void>((done) => arrive.push(done));
      const { container } = render(<SeasonSky />);
      expect(ghost(container)).toBeNull();
      setSeason("winter");
      expect(sky(container).dataset.season).toBe("winter");
      expect(ghost(container)?.dataset).toMatchObject({
        season: "autumn",
        theme: "light",
      });
      // The old picture stays on top until the new one can be shown.
      await act(() => vi.advanceTimersByTimeAsync(1000));
      expect(ghost(container)?.dataset.gone).toBeUndefined();
      arrive.forEach((done) => done());
      await act(() => vi.advanceTimersByTimeAsync(100));
      expect(ghost(container)?.dataset.gone).toBe("");
      await act(() => vi.advanceTimersByTimeAsync(2000));
      expect(ghost(container)).toBeNull();
    });

    it("changes at once under reduced motion", () => {
      matching = ["max-width: 760px", "prefers-reduced-motion"];
      const { container } = render(<SeasonSky />);
      setSeason("winter");
      expect(sky(container).dataset.season).toBe("winter");
      expect(ghost(container)).toBeNull();
    });
  });

  describe("the moving picture", () => {
    it("starts in a worker, once, with the picture of this season", () => {
      const { container, worker } = showMoving();
      expect(FakeWorker.all).toHaveLength(1);
      expect(worker.last("show")).toMatchObject({
        name: "autumn-light",
        fade: 0,
      });
      expect(worker.last("run")).toMatchObject({ on: true });
      expect(canvas(container)!.dataset.on).toBe("");
      // Now that it covers the still picture, that one need not be painted.
      expect(sky(container).dataset.live).toBe("");
    });

    it("follows the theme and the season, dissolving", async () => {
      const { container, worker } = showMoving();
      await setDark(true);
      expect(worker.last("show")).toMatchObject({ name: "autumn-dark" });
      expect(worker.last("show")!.fade).toBeGreaterThan(0);
      setSeason("spring");
      expect(worker.last("show")).toMatchObject({ name: "spring-dark" });
      expect(FakeWorker.all).toHaveLength(1);
      expect(ghost(container)).toBeNull();
    });

    it("fills the page without its scroll bar, whatever comes or goes", () => {
      const { container, worker } = showMoving();
      const box = vi.spyOn(sky(container), "clientWidth", "get");
      box.mockReturnValue(1905);
      act(() => {
        FakeRuler.all[0].changed();
        vi.advanceTimersByTime(50);
      });
      expect(worker.last("size")).toMatchObject({ width: 1905 });
    });

    it("matches the still picture, so that nobody sees the change-over", () => {
      const css = readFileSync("components/student/season-sky.css", "utf8");
      const percent = (share: number) => `${Math.round(share * 100)}%`;
      // Held at the same point, and upright at the same shape of the window.
      expect(css).toContain(
        `background: ${FOCUS.map(percent).join(" ")} / cover`
      );
      expect(css).toContain(`@media ${TALL}`);
      // The haze begins, ends and leaves out the same places.
      const { from, to, oval } = HAZE_AT;
      const stops = css.match(/calc\(var\(--(above|below)\).*\d%(?=,|$)/gm);
      expect(stops?.map((line) => line.split(" ").at(-1))).toEqual([
        percent(from),
        percent(to),
      ]);
      const [, size, place, inner] =
        /[^-]mask-image: radial-gradient\(\s*ellipse (.+) at (.+),\s*rgb.* (\d+%),/.exec(
          css
        )!;
      expect(size).toBe(`${percent(oval.width)} ${percent(oval.height)}`);
      expect(place).toBe(`${percent(oval.x)} ${percent(oval.y)}`);
      expect(inner).toBe(percent(oval.inner));
    });

    it("takes the strength of its haze from the stylesheet", () => {
      const { container, worker, rerender } = showMoving();
      const style = sky(container).style;
      vi.spyOn(sky(container), "clientWidth", "get").mockReturnValue(1680);
      style.setProperty("--air", "#ff8000");
      style.setProperty("--top", "0.1");
      style.setProperty("--low", "0.4");
      style.setProperty("--rail", "0.3");
      style.setProperty("--corner", "1");
      rerender(<SeasonSky full />);
      expect(worker.last("haze")!.haze as Haze).toEqual({
        colour: [1, 128 / 255, 0],
        veil: [0.1, 0.4, 0.3, 1],
        rail: 0.05,
      });
    });

    it("rests while the tab is hidden, and frees its memory after a while", () => {
      const { container, worker } = showMoving();
      setHidden(true);
      expect(worker.last("run")).toMatchObject({ on: false });
      setHidden(false);
      expect(worker.last("run")).toMatchObject({ on: true });
      wait(30_000);
      expect(worker.ended).toBe(false);
      setHidden(true);
      wait(30_000);
      expect(worker.ended).toBe(true);
      expect(canvas(container)).toBeNull();
      expect(container.querySelector(".st-still")).not.toBeNull();
      // Back again: a new engine takes over from the still picture.
      setHidden(false);
      wait(400);
      expect(FakeWorker.all).toHaveLength(2);
    });

    it("lets the wind die down when nobody is there, until someone is", () => {
      const { worker } = showMoving();
      wait(60_000);
      act(() => void window.dispatchEvent(new Event("scroll")));
      wait(60_000);
      expect(worker.last("wind")).toBeUndefined();
      wait(60_000);
      expect(worker.last("wind")).toMatchObject({ on: false });
      expect(worker.ended).toBe(false);
      act(() => void window.dispatchEvent(new Event("keydown")));
      expect(worker.last("wind")).toMatchObject({ on: true });
    });

    it("steps aside for an event's own sky and comes back after it", () => {
      const { container, worker } = showMoving();
      act(() => ambience.openAmbience("e1", ["#112233"]));
      expect(sky(container).dataset.hidden).toBe("true");
      expect(worker.last("run")).toMatchObject({ on: false });
      expect(document.documentElement.dataset.seasonSky).toBeUndefined();
      act(() => ambience.closeAmbience("e1"));
      expect(sky(container).dataset.hidden).toBe("false");
      expect(worker.last("run")).toMatchObject({ on: true });
      expect(document.documentElement.dataset.seasonSky).toBe("");
    });

    it("moves along to the next page instead of starting again", () => {
      const { container, unmount, worker } = showMoving();
      const before = canvas(container);
      unmount();
      expect(worker.last("run")).toMatchObject({ on: false });
      const next = render(<SeasonSky />);
      expect(canvas(next.container)).toBe(before);
      expect(worker.last("run")).toMatchObject({ on: true });
      wait(30_000);
      expect(FakeWorker.all).toHaveLength(1);
      expect(worker.ended).toBe(false);
    });

    it("never shows the old theme when it comes back to a page", async () => {
      const { unmount, worker } = showMoving();
      unmount();
      await setDark(true);
      const { container } = render(<SeasonSky />);
      expect(canvas(container)!.dataset.on).toBeUndefined();
      expect(ghost(container)).toBeNull();
      expect(worker.last("show")).toMatchObject({
        name: "autumn-dark",
        fade: 0,
      });
    });

    it("lets go of everything when no page shows it any more", () => {
      const removed = vi.spyOn(window, "removeEventListener");
      const { unmount, worker } = showMoving();
      unmount();
      wait(30_000);
      expect(worker.ended).toBe(true);
      const names = removed.mock.calls.map(([name]) => name);
      expect(names).toContain("resize");
      expect(names).toContain("pointermove");
      expect(names).toContain("keydown");
      expect(FakeRuler.all[0].watching).toBe(false);
    });

    it.each([
      ["cannot start", { is: "failed", why: "no WebGL2" }],
      ["cannot keep up", { is: "level", level: 3 }],
    ])("goes back to the still picture for good if it %s", (_, message) => {
      const { container, worker } = showMoving();
      worker.answer(message);
      wait(1000);
      expect(worker.ended).toBe(true);
      expect(canvas(container)).toBeNull();
      expect(sky(container).dataset.live).toBeUndefined();
      setSeason("spring");
      wait(3000);
      expect(FakeWorker.all).toHaveLength(1);
      expect(sky(container).dataset.season).toBe("spring");
    });
  });
});
