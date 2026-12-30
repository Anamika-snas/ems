/**
 * The one moving sky of the site.
 *
 * Every page area has its own frame, so the element that holds the sky is
 * replaced when you go from, say, the dashboard to notifications. The canvas
 * is not: it is kept here, outside React, and moved into whichever holder is
 * on the page, so the season carries on without a blink. Nothing in here
 * re-renders a component.
 *
 * What the visitor sees, from the bottom up:
 *   .st-still   the season as a plain picture, put there by CSS alone; it is
 *               there from the first paint and is all that phones, reduced
 *               motion and work screens ever load
 *   canvas      the same picture, moving; fades in once its first frame is up
 *   .st-ghost   the previous picture for the second it takes to give way
 */

import { fileOf, LOOKS, mapOf, type SkyName } from "./scenes";
import type { Haze } from "./sky-gl";
import type { FromWorker, ToWorker } from "./sky-worker";

export type SkyState = {
  name: SkyName;
  /** Motion is wanted and allowed right now. */
  moving: boolean;
  /** The screen is wide enough for the layered pictures the canvas uses. */
  wide: boolean;
  /** How long one season takes to give way to the next (0 = at once). */
  fade: number;
};

/** Screens that get the tall pictures; the same test as in season-sky.css. */
export const TALL = "(max-aspect-ratio: 4/5)";
/** Paused for this long (hidden tab, event page, other area): free it all. */
const REST_MS = 20_000;
/** Nobody touched the computer for this long: the wind dies down. */
const ALONE_MS = 90_000;
/** A little longer than the canvas takes to fade in or out (.st-live). */
const FADED_MS = 900;

type Timer = ReturnType<typeof setTimeout>;

let holder: HTMLElement | null = null;
/** The holder has just come onto the page: nothing in it has been seen yet. */
let fresh = false;
let state: SkyState | null = null;

let canvas: HTMLCanvasElement | null = null;
let worker: Worker | null = null;
/** Notices when the canvas gets another size (a scroll bar comes or goes). */
let ruler: ResizeObserver | null = null;
/** The season the canvas shows, and the one it was last asked for. */
let shown: SkyName | null = null;
let asked: SkyName | null = null;
/** The canvas has faded in: the picture underneath need not be painted. */
let full = false;
/** Drawing did not work out here: stay with the still picture. */
let gaveUp = false;

let starting = 0;
let filling: Timer | undefined;
let resting: Timer | undefined;

/** When someone last moved, scrolled or typed, and whether they are away. */
let touched = 0;
let alone = false;
let watching: Timer | undefined;

const tell = (message: ToWorker, transfer: Transferable[] = []) =>
  worker?.postMessage(message, transfer);

const later = (run: () => void): number =>
  typeof requestIdleCallback === "function"
    ? requestIdleCallback(run, { timeout: 1500 })
    : (setTimeout(run, 300) as unknown as number);
const forget = (id: number) =>
  typeof cancelIdleCallback === "function"
    ? cancelIdleCallback(id)
    : clearTimeout(id);

const readsAvif = () =>
  typeof CSS !== "undefined" &&
  !!CSS.supports?.(
    "background-image",
    'image-set(url("a") type("image/avif"))'
  );

function supported() {
  if (typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined")
    return false;
  if (!("transferControlToOffscreen" in HTMLCanvasElement.prototype))
    return false;
  // Data saver, or a very small computer: the still picture is kinder.
  const here = navigator as Navigator & {
    connection?: { saveData?: boolean };
    deviceMemory?: number;
  };
  return (
    !here.connection?.saveData &&
    (here.deviceMemory ?? 8) > 2 &&
    (navigator.hardwareConcurrency ?? 8) > 2
  );
}

function cover(on: boolean) {
  if (!holder) return;
  if (on) holder.dataset.live = "";
  else delete holder.dataset.live;
}

/** Put the canvas in front, or let the still picture take over again. */
function reveal(on: boolean) {
  clearTimeout(filling);
  if (!canvas) return;
  if (on) {
    canvas.dataset.on = "";
    filling = setTimeout(() => {
      full = true;
      cover(true);
    }, FADED_MS);
  } else {
    full = false;
    cover(false);
    delete canvas.dataset.on;
  }
}

/** The area the sky fills: the window without the page's scroll bar. */
function measure() {
  const ratio = window.devicePixelRatio || 1;
  const width = holder?.clientWidth || window.innerWidth;
  const height = holder?.clientHeight || window.innerHeight;
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: Math.max(1, Math.round(height * ratio)),
  };
}

/** Width of the sidebar the haze reaches under (see season-sky.css). */
const SIDEBAR = 84;
/**
 * The haze the stylesheet gives the still picture here and now. The strengths
 * are read from it; the places are those of its gradients.
 */
function haze(): Haze {
  const width = holder?.clientWidth || window.innerWidth;
  const at = (share: number, pixels: number) => share + pixels / width;
  const column = holder?.dataset.full !== "true";
  const style = holder && getComputedStyle(holder);
  const read = (name: string) => style?.getPropertyValue(name).trim() ?? "";
  const colour = parseInt(read("--air").slice(1), 16);
  const strength = (name: string) => parseFloat(read(name)) || 0;
  return {
    colour: Number.isNaN(colour)
      ? [1, 1, 1]
      : [
          (colour >> 16) / 255,
          ((colour >> 8) & 255) / 255,
          (colour & 255) / 255,
        ],
    veil: [strength("--side"), strength("--middle"), strength("--flat")],
    sides: column
      ? [0, at(0.5, 254), 210 / width, at(0.64, 574)]
      : [0.26, 0.74, 0.14, 1.14],
    middle: column ? [at(0.36, -498), at(0.64, 582)] : [0.1, 0.92],
    top: column ? [0.2, 0.36] : [-1, 0],
    under: SIDEBAR / width,
  };
}

let resizing = 0;
const onResize = () => {
  cancelAnimationFrame(resizing);
  resizing = requestAnimationFrame(() => {
    tell({ do: "size", ...measure() });
    tell({ do: "haze", haze: haze() });
  });
};
let pointed = 0;
const onPointer = (event: PointerEvent) => {
  // The view follows lazily, so a few messages a second are plenty.
  if (event.pointerType !== "mouse" || !state?.moving) return;
  if (event.timeStamp - pointed < 50) return;
  pointed = event.timeStamp;
  tell({
    do: "lean",
    x: (event.clientX / window.innerWidth) * 2 - 1,
    y: (event.clientY / window.innerHeight) * 2 - 1,
  });
};

/** Asks now and then if anyone is still there. */
function watch() {
  clearTimeout(watching);
  const left = touched + ALONE_MS - performance.now();
  if (left > 0) watching = setTimeout(watch, left);
  const gone = left <= 0;
  if (gone === alone) return;
  alone = gone;
  tell({ do: "wind", on: !gone });
}
const TOUCHES = ["pointermove", "pointerdown", "wheel", "scroll", "keydown"];
const onTouch = () => {
  touched = performance.now();
  if (alone) watch();
};

function start() {
  canvas = document.createElement("canvas");
  canvas.className = "st-live";
  holder?.append(canvas);
  worker = new Worker(new URL("./sky-worker.ts", import.meta.url), {
    type: "module",
    name: "season-sky",
  });
  worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
    if (data.is === "shown") {
      shown = data.name as SkyName;
      if (!full) reveal(true);
    } else if (data.is === "level") {
      if (canvas) canvas.dataset.level = String(data.level);
      if (data.level >= 3) giveUp();
    } else giveUp();
  };
  worker.onerror = giveUp;
  const offscreen = canvas.transferControlToOffscreen();
  tell({ do: "start", canvas: offscreen, ...measure() }, [offscreen]);
  ruler = new ResizeObserver(onResize);
  ruler.observe(canvas);
  window.addEventListener("resize", onResize, { passive: true });
  window.addEventListener("pointermove", onPointer, { passive: true });
  // Caught on the way down: scrolling inside the page does not bubble up.
  for (const type of TOUCHES)
    window.addEventListener(type, onTouch, { passive: true, capture: true });
  alone = false;
  onTouch();
  watch();
}

/** Free the worker, the canvas and everything the graphics chip holds. */
function stop() {
  if (starting) forget(starting);
  starting = 0;
  clearTimeout(resting);
  reveal(false);
  ruler?.disconnect();
  window.removeEventListener("resize", onResize);
  window.removeEventListener("pointermove", onPointer);
  for (const type of TOUCHES)
    window.removeEventListener(type, onTouch, { capture: true });
  clearTimeout(watching);
  cancelAnimationFrame(resizing);
  worker?.terminate();
  canvas?.remove();
  worker = canvas = ruler = shown = asked = null;
}

/** Back to the still picture for good. */
function giveUp() {
  gaveUp = true;
  reveal(false);
  setTimeout(stop, FADED_MS);
}

/** Paused: after a while, fade to the still picture and free the memory. */
function rest() {
  clearTimeout(resting);
  if (!worker) return;
  resting = setTimeout(() => {
    reveal(false);
    resting = setTimeout(stop, FADED_MS);
  }, REST_MS);
}

function ask() {
  if (!state || !worker || asked === state.name) return;
  const { name, fade } = state;
  asked = name;
  const look = LOOKS[name];
  const address = (path: string) => new URL(path, window.location.href).href;
  const files = (layer: "far" | "near") =>
    (readsAvif() ? (["avif", "webp"] as const) : (["webp"] as const)).map(
      (type) => address(fileOf(name, layer, type))
    );
  tell({
    do: "show",
    name,
    look,
    far: files("far"),
    near: files("near"),
    map: address(mapOf(name)),
    sprites: look.sprites ? address(look.sprites) : null,
    fade: shown ? fade : 0,
    haze: haze(),
  });
}

/** Keep the old picture on top until the new one is ready, then let it go. */
function ghost(old: SkyName, name: SkyName, fade: number) {
  if (!holder || fade <= 0) return;
  holder.querySelectorAll(".st-ghost").forEach((g) => g.remove());
  const element = document.createElement("div");
  element.className = "st-still st-ghost";
  [element.dataset.season, element.dataset.theme] = old.split("-");
  element.style.transitionDuration = `${fade}ms`;
  holder.append(element);
  const type = readsAvif() ? "avif" : "webp";
  const layers = window.matchMedia(TALL).matches
    ? (["tall"] as const)
    : (["far", "near"] as const);
  const ready = Promise.all(
    layers.map((layer) => {
      const image = new Image();
      image.src = fileOf(name, layer, type);
      return image.decode?.().catch(() => undefined);
    })
  );
  const patience = new Promise((done) => setTimeout(done, 2500));
  Promise.race([ready, patience]).then(() =>
    requestAnimationFrame(() => {
      element.dataset.gone = "";
      setTimeout(() => element.remove(), fade + 100);
    })
  );
}

/** Give the sky a place on the page. Returns the way to take it back. */
export function holdSky(element: HTMLElement) {
  holder = element;
  fresh = true;
  if (canvas) element.append(canvas);
  return () => {
    if (holder !== element) return;
    holder = null;
    canvas?.remove();
    tell({ do: "run", on: false });
    rest();
  };
}

/** Say what the sky should be now; it finds its own way there. */
export function setSky(next: SkyState) {
  const before = state;
  const arrived = fresh;
  state = next;
  fresh = false;

  // Back from an area without a sky, in another theme: begin with the right
  // still picture instead of a glimpse of the old one.
  if (arrived && shown && shown !== next.name) {
    reveal(false);
    shown = asked = null;
  }
  if (canvas) canvas.hidden = !next.wide;
  const live = next.wide && canvas !== null && shown !== null;
  cover(live && full);
  if (before && before.name !== next.name && !arrived && !live)
    ghost(before.name, next.name, next.fade);

  if (worker) {
    if (next.wide) ask();
    tell({ do: "haze", haze: haze() });
    tell({ do: "run", on: next.moving });
    if (!next.moving) rest();
    else {
      clearTimeout(resting);
      onTouch();
      if (live && !full) reveal(true);
    }
    return;
  }
  if (!next.moving || gaveUp || starting || !supported()) return;
  // First visit: the page and its still picture go first.
  starting = later(() => {
    starting = 0;
    if (!state?.moving || !holder || worker) return;
    try {
      start();
    } catch {
      giveUp();
      return;
    }
    ask();
    tell({ do: "run", on: true });
  });
}
