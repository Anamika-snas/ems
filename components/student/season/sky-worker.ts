/**
 * Runs the season's engine (sky-gl.ts) in a worker, so drawing never holds up
 * scrolling, typing or page changes, and a busy page never makes it stutter.
 *
 * Kept light on purpose: about 25 pictures a second whatever the display's
 * rate, asleep in between, nothing at all while paused. Everything moves so
 * slowly (two pixels a picture at most) that more would only cost power: the
 * browser puts the whole page together again for each one. The page itself
 * scrolls at the display's own rate. When nobody has touched the computer for
 * a while, the wind dies down and the drawing stops. If a computer cannot keep
 * up, it draws fewer pixels, then fewer pictures, then asks the page for the
 * still one.
 */

import { GRID, SkyGl, type Haze, type ScenePictures } from "./sky-gl";
import type { SkyLook } from "./scenes";

export type ToWorker =
  | { do: "start"; canvas: OffscreenCanvas; width: number; height: number }
  | { do: "size"; width: number; height: number }
  | {
      do: "show";
      name: string;
      look: SkyLook;
      /** Full addresses, best format first. */
      far: string[];
      near: string[];
      map: string;
      sprites: string | null;
      fade: number;
      haze: Haze;
    }
  | { do: "haze"; haze: Haze }
  | { do: "run"; on: boolean }
  /** Someone is there to see it: let the wind blow, or let it die down. */
  | { do: "wind"; on: boolean }
  | { do: "lean"; x: number; y: number };

export type FromWorker =
  | { is: "shown"; name: string }
  | { is: "level"; level: number }
  | { is: "failed"; why: string };

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<ToWorker>) => void) | null;
  postMessage: (message: FromWorker) => void;
  requestAnimationFrame?: (tick: (now: number) => void) => number;
};
const say = (message: FromWorker) => scope.postMessage(message);
const nextFrame = (tick: (now: number) => void): number =>
  scope.requestAnimationFrame
    ? scope.requestAnimationFrame(tick)
    : (setTimeout(() => tick(performance.now()), 16) as unknown as number);

/** Never draw more pixels than a 1080p screen has: the pictures are soft. */
const MOST_PIXELS = 1920 * 1080;
/** Share of the full resolution, and pictures a second, at each level. */
const LEVELS = [
  { scale: 1, rate: 25 },
  { scale: 0.75, rate: 25 },
  { scale: 0.6, rate: 18 },
];
/** How quickly the haze follows from one page to the next (ms). */
const HAZE_MS = 240;
/** How long the wind takes to pick up, and to die down (ms). */
const WIND_MS = 3000;

let canvas: OffscreenCanvas | null = null;
let engine: SkyGl | null = null;
let size = { width: 1, height: 1 };
let level = 0;
let running = false;
/** The next frame, or the sleep before it. */
let frame = 0;
let request = 0;
let loading = false;

// Time the season itself has lived: it stands still while paused.
let clock = 0;
/** When the last picture was drawn, and when the last refresh came by. */
let last = 0;
let before = 0;
const want = { x: 0, y: 0 };
const lean = { x: 0, y: 0 };
/** 0 is the still painting; every season starts from there. */
let wind = 0;
let wantWind = 1;

const NO_HAZE: Haze = {
  colour: [1, 1, 1],
  veil: [0, 0, 0],
  sides: [0, 1, 1, 1],
  middle: [0, 1],
  top: [-1, 0],
  under: 0,
};
/** The haze on screen, where it is going, and the one the next season has. */
let haze = NO_HAZE;
let wantHaze = NO_HAZE;
let nextHaze = NO_HAZE;

// Time between two refreshes of the display, learnt after every start.
let period = 0;
let samples: number[] = [];
let slow = 0;
let seen = 0;

function applySize() {
  if (!canvas) return;
  const pixels = size.width * size.height;
  const scale =
    Math.min(1, Math.sqrt(MOST_PIXELS / pixels)) *
    LEVELS[Math.min(level, LEVELS.length - 1)].scale;
  const width = Math.max(1, Math.round(size.width * scale));
  const height = Math.max(1, Math.round(size.height * scale));
  if (canvas.width === width && canvas.height === height) return;
  canvas.width = width;
  canvas.height = height;
}

function draw() {
  engine?.draw(clock, lean.x, lean.y, haze, wind * wind * (3 - 2 * wind));
}

/** Ease the haze towards what the page wants; true once it is there. */
function clearUp(step: number) {
  if (haze === wantHaze) return true;
  const share = 1 - Math.exp(-step / HAZE_MS);
  let left = 0;
  const near = (from: number[], to: number[]) =>
    from.map((value, i) => {
      const next = value + (to[i] - value) * share;
      left += Math.abs(to[i] - next);
      return next;
    });
  const next: Haze = {
    colour: near(haze.colour, wantHaze.colour),
    veil: near(haze.veil, wantHaze.veil),
    sides: near(haze.sides, wantHaze.sides),
    middle: near(haze.middle, wantHaze.middle),
    top: near(haze.top, wantHaze.top),
    under: wantHaze.under,
  };
  haze = left < 0.004 ? wantHaze : next;
  return haze === wantHaze;
}

const busy = () =>
  engine !== null &&
  ((running && (wind > 0 || wantWind > 0)) ||
    engine.fading ||
    haze !== wantHaze);

function wake() {
  if (frame || !busy()) return;
  last = 0;
  before = 0;
  period = 0;
  samples = [];
  seen = 0;
  slow = 0;
  frame = nextFrame(tick);
}

function tick(now: number) {
  frame = 0;
  if (!busy()) return;
  const step = last ? now - last : 0;

  // Learn the display's rate, then draw at every so many refreshes of it.
  if (!period) {
    if (before && now > before) samples.push(now - before);
    before = now;
    if (samples.length >= 24) {
      const usual = samples.sort((a, b) => a - b)[8];
      // No display is slower than 30 a second: then it is the drawing that is.
      period = Math.min(34, Math.max(3, usual));
    }
  }
  const pace = 1000 / LEVELS[Math.min(level, LEVELS.length - 1)].rate;
  const beat = period ? Math.max(1, Math.round(pace / period)) * period : pace;
  if (step && step < beat - (period || 8) / 2) {
    frame = nextFrame(tick);
    return;
  }

  last = now;
  clock += Math.min(step, 100);
  if (step) {
    const ease = 1 - Math.exp(-step / 420);
    lean.x += (want.x - lean.x) * ease;
    lean.y += (want.y - lean.y) * ease;
    const change = Math.min(step, 100) / WIND_MS;
    wind = Math.max(0, Math.min(1, wind + (wantWind ? change : -change)));
  }
  clearUp(step || 16);
  draw();
  if (period && step) watch(step, beat);

  // Sleep through the refreshes in between instead of being woken for each.
  // Waking up takes about two of them.
  const pause = period ? beat - period * 2.6 : 0;
  if (pause > 4)
    frame = setTimeout(() => {
      frame = nextFrame(tick);
    }, pause) as unknown as number;
  else frame = nextFrame(tick);
}

/** Pictures come late a third of the time, for some seconds: do less work. */
function watch(step: number, planned: number) {
  // One long gap (a computer that slept) must not count for much.
  const time = Math.min(step, 400);
  seen += time;
  if (seen < 4000) return;
  const late = step > planned * 1.45 ? 1 : 0;
  slow += (late - slow) * (1 - Math.exp(-time / 8000));
  if (slow < 0.34) return;
  slow = 0;
  seen = 0;
  level++;
  say({ is: "level", level });
  if (level < LEVELS.length) applySize();
  else running = false;
}

async function bitmap(urls: string[], options?: ImageBitmapOptions) {
  let problem: unknown;
  for (const url of urls)
    try {
      const reply = await fetch(url);
      if (!reply.ok) throw new Error(`${reply.status} ${url}`);
      return await createImageBitmap(await reply.blob(), options);
    } catch (error) {
      problem = error;
    }
  throw problem;
}

/** Marks the parts of the near picture that hold anything (and a rim). */
function cellsOf(near: ImageBitmap) {
  const { cols, rows } = GRID;
  const small = new OffscreenCanvas(cols * 2, rows * 2);
  const context = small.getContext("2d", { willReadFrequently: true })!;
  context.imageSmoothingQuality = "high";
  context.drawImage(near, 0, 0, cols * 2, rows * 2);
  const { data } = context.getImageData(0, 0, cols * 2, rows * 2);
  const cells = new Uint8Array(cols * rows);
  for (let y = 0; y < rows * 2; y++)
    for (let x = 0; x < cols * 2; x++) {
      if (data[(y * cols * 2 + x) * 4 + 3] < 2) continue;
      const cx = x >> 1;
      const cy = y >> 1;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const u = cx + dx;
          const v = cy + dy;
          if (u >= 0 && v >= 0 && u < cols && v < rows) cells[v * cols + u] = 1;
        }
    }
  return cells;
}

async function show(message: Extract<ToWorker, { do: "show" }>) {
  const ticket = ++request;
  loading = true;
  nextHaze = message.haze;
  const plain: ImageBitmapOptions = { colorSpaceConversion: "none" };
  const [far, near, map, sprites] = await Promise.all([
    bitmap(message.far, plain),
    bitmap(message.near, { ...plain, premultiplyAlpha: "premultiply" }),
    bitmap([message.map], plain),
    message.sprites
      ? bitmap([message.sprites], { ...plain, premultiplyAlpha: "premultiply" })
      : null,
  ]);
  const pictures: ScenePictures = {
    far,
    near,
    map,
    sprites,
    cells: cellsOf(near),
  };
  // A newer season was asked for while this one was loading.
  if (ticket !== request || !engine) {
    for (const p of [far, near, map, sprites]) p?.close();
    return;
  }
  loading = false;
  // The dissolve starts from what is on screen, so draw that first.
  draw();
  engine.show(message.look, pictures, clock, message.fade);
  haze = wantHaze = nextHaze;
  draw();
  say({ is: "shown", name: message.name });
  wake();
}

const failed = (error: unknown) =>
  say({
    is: "failed",
    why: error instanceof Error ? error.message : "unknown",
  });

scope.onmessage = ({ data }) => {
  switch (data.do) {
    case "start": {
      canvas = data.canvas;
      size = data;
      try {
        applySize();
        const gl = canvas.getContext("webgl2", {
          alpha: false,
          antialias: false,
          depth: false,
          stencil: false,
          desynchronized: false,
          powerPreference: "low-power",
          // A computer without a graphics chip gets the still picture.
          failIfMajorPerformanceCaveat: true,
        });
        if (!gl) throw new Error("no WebGL2");
        canvas.addEventListener("webglcontextlost", () => {
          engine = null;
          failed(new Error("context lost"));
        });
        engine = new SkyGl(gl);
      } catch (error) {
        failed(error);
      }
      return;
    }
    case "size":
      size = data;
      applySize();
      // A resized canvas is empty until it is drawn again.
      draw();
      return;
    case "show":
      show(data).catch(failed);
      return;
    case "haze":
      // Meant for the season that is still on its way.
      if (loading) nextHaze = data.haze;
      else {
        wantHaze = data.haze;
        wake();
      }
      return;
    case "run":
      running = data.on && level < LEVELS.length;
      if (running) wake();
      return;
    case "wind":
      wantWind = data.on ? 1 : 0;
      wake();
      return;
    case "lean":
      want.x = data.x;
      want.y = data.y;
  }
};
