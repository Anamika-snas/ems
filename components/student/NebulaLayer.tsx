"use client";

import dynamic from "next/dynamic";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { CSSProperties } from "react";
import {
  createNebula,
  makeBrights,
  makeStars,
  regionColors,
  seedOf,
  starRgb,
  starTile,
  type NebulaOptions,
} from "@/lib/utils/nebula";
import {
  labToHex,
  srgbToOklab,
  toneColors,
  type Lab,
  type Mode,
} from "@/lib/utils/mesh";
import type { Ambience } from "./event-ambience";
import { lineUp, type Scene, type Spec } from "./nebula-scenes";
import { useThemeMode } from "./usePosterPalette";

/**
 * Off by default: Unicorn's free plan stamps a watermark on published scenes.
 * On a paid plan, set NEXT_PUBLIC_UNICORN_BACKDROP=true to show the real
 * Unicorn Studio scene (dark theme) over the built-in sky.
 */
const USE_UNICORN = process.env.NEXT_PUBLIC_UNICORN_BACKDROP === "true";
const NebulaLive = dynamic(() => import("./NebulaLive"), { ssr: false });

/** The light theme's sky: a painted cloud picture (public/sky). */
const LIGHT_SKY = "/sky/light-clouds.png";

/** Crossfade between two skies, ms. Keep in step with `.st-neb-scene`. */
const SWAP_MS = 700;
/** The haze's own fade-in, ms. Keep in step with `.st-neb-cloud`. */
const HAZE_MS = 900;
/** Extra wait before giving up on a fade's own "finished" signal, ms. */
const BACKSTOP_MS = 1500;
/** Longest stretch of cloud drawing before the page gets a turn, ms. */
const SLICE_MS = 7;

// Cloud picture sizes. Small on purpose: clouds are soft, the browser's
// smooth upscale is free, and the picture is drawn once.
const SIZES = {
  wide: { w: 800, h: 500, hw: 520, hh: 325 },
  tall: { w: 500, h: 800, hw: 325, hh: 520 },
  liteWide: { w: 534, h: 300, hw: 0, hh: 0 },
  liteTall: { w: 300, h: 534, hw: 0, hh: 0 },
};

// Faint stars: tiled pictures, all on one still layer. Different tile sizes
// keep the repeat from showing.
const STAR_TILES = [
  { tile: 380, count: 12 },
  { tile: 520, count: 20 },
  { tile: 460, count: 16 },
  { tile: 640, count: 26 },
  { tile: 580, count: 21 },
];

function useMedia(query: string) {
  const subscribe = useCallback(
    (notify: () => void) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", notify);
      return () => media.removeEventListener("change", notify);
    },
    [query]
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false
  );
}

const watchTab = (notify: () => void) => {
  document.addEventListener("visibilitychange", notify);
  return () => document.removeEventListener("visibilitychange", notify);
};

/** `--neb-fade` in ms ("450ms" or "0.45s"). */
function fadeMs() {
  const raw = getComputedStyle(document.documentElement)
    .getPropertyValue("--neb-fade")
    .trim();
  const n = parseFloat(raw);
  if (!Number.isFinite(n)) return 450;
  return /ms$/i.test(raw) ? n : n * 1000;
}

/**
 * The event sky: one fixed, full-screen layer behind the page, the top bar
 * and the sidebar. Fades in once a sky is drawn, fades out when `target`
 * goes null, then calls `onGone` so the frame can unmount it: nothing runs
 * while no event page is open.
 */
export function NebulaLayer({
  target,
  onGone,
}: {
  target: Ambience | null;
  onGone: () => void;
}) {
  const mode = useThemeMode();
  const lite = useMedia("(max-width: 767px)");
  const tall = useMedia("(orientation: portrait)");
  const hidden = useSyncExternalStore(
    watchTab,
    () => document.hidden,
    () => false
  );
  // One sky normally; two while a new one fades in over the old.
  const [scenes, setScenes] = useState<Scene[]>([]);
  // Has the sky in `scenes` been on screen?
  const shown = useRef(false);

  const key = target ? target.key : null;
  const colours = target ? target.palette.join("|") : null;
  const themed = target ? target.themed : false;
  // The light sky without a club pick is the painted picture: the poster's
  // colours do not change it, so they are left out of its id. (A poster that
  // finishes loading late must not start a second, identical sky.)
  const look = mode === "light" && !themed ? "picture" : colours;
  const spec = useMemo<Spec | null>(
    () =>
      key !== null && colours !== null
        ? {
            id: [key, look, themed, mode, lite, tall].join("·"),
            key,
            palette: colours.split("|"),
            themed,
            mode,
            lite,
            tall,
          }
        : null,
    [key, colours, look, themed, mode, lite, tall]
  );

  // Line up the sky that is wanted now. Derived while rendering: `lineUp`
  // hands back the same list once the wanted sky is in it, so this settles
  // in one extra pass.
  const wanted = spec ? lineUp(scenes, spec) : scenes;
  if (wanted !== scenes) setScenes(wanted);

  const empty = scenes.length === 0;
  const on = key !== null && scenes.some((s) => s.ready && s.spec.key === key);
  // The sky on screen belongs to an event that is no longer open.
  const stale = !empty && scenes[0].spec.key !== key;

  const onReady = useCallback((id: string) => {
    setScenes((list) =>
      list.map((s) =>
        s.spec.id === id && !s.ready ? { ...s, ready: true } : s
      )
    );
  }, []);

  // Once a new sky has faded in over the old one, drop the old one. The end
  // of its fade says when; the timer is the backstop for a fade that never
  // ran (a wall clock alone would cut a slow machine's fade short).
  const onShown = useCallback((id: string) => {
    setScenes((list) => {
      const at = list.findIndex((s) => s.spec.id === id);
      return at > 0 ? list.slice(at) : list;
    });
  }, []);
  const swapped = scenes.length > 1 && scenes[scenes.length - 1].ready;
  useEffect(() => {
    if (!swapped) return;
    const timer = setTimeout(
      () => setScenes((list) => list.slice(-1)),
      SWAP_MS + BACKSTOP_MS
    );
    return () => clearTimeout(timer);
  }, [swapped]);

  // The top bar and the sidebar go see-through while the sky is on, and come
  // back as it fades out (see the "chrome" rules in student.css).
  useEffect(() => {
    const root = document.documentElement;
    if (on) {
      shown.current = true;
      root.dataset.ambience = "on";
    } else if (stale && shown.current) root.dataset.ambience = "closing";
    else delete root.dataset.ambience;
  }, [on, stale]);
  useEffect(
    () => () => {
      delete document.documentElement.dataset.ambience;
    },
    []
  );

  // Closed (or another event opened): let the fade-out finish, then clear.
  const clear = useCallback(() => {
    shown.current = false;
    setScenes([]);
  }, []);
  useEffect(() => {
    if (!stale) return;
    // The end of the fade (onTransitionEnd below) normally gets here first.
    const timer = setTimeout(clear, shown.current ? fadeMs() + BACKSTOP_MS : 0);
    return () => clearTimeout(timer);
  }, [stale, clear]);

  useEffect(() => {
    if (key === null && empty) onGone();
  }, [key, empty, onGone]);

  return (
    <>
      <div
        className="st-neb"
        data-on={on}
        data-mode={mode}
        data-paused={hidden}
        data-lite={lite}
        aria-hidden
        onTransitionEnd={(e) => {
          if (
            stale &&
            e.target === e.currentTarget &&
            e.propertyName === "opacity"
          )
            clear();
        }}
      >
        {scenes.map((s) => (
          <NebulaScene
            key={s.spec.id}
            spec={s.spec}
            ready={s.ready}
            swap={s.swap}
            onReady={onReady}
            onShown={onShown}
          />
        ))}
        <div className="st-neb-veil" />
        <div className="st-neb-shade st-neb-shade--top" />
        <div className="st-neb-shade st-neb-shade--side" />
        <div className="st-neb-grain" />
      </div>
      {/* Above the page, under the bars: softens what scrolls beneath them. */}
      <div
        className="st-neb-bar st-neb-bar--top"
        data-on={on}
        data-mode={mode}
        aria-hidden
      />
      <div
        className="st-neb-bar st-neb-bar--bottom"
        data-on={on}
        data-mode={mode}
        aria-hidden
      />
    </>
  );
}

/**
 * One sky: the cloud picture (drawn once, then only moved by CSS), a few
 * bright stars that twinkle, and the faint stars on one still layer.
 */
function NebulaScene({
  spec,
  ready,
  swap,
  onReady,
  onShown,
}: {
  spec: Spec;
  ready: boolean;
  swap: boolean;
  /** The clouds are drawn. */
  onReady: (id: string) => void;
  /** This sky has finished fading in over the one before it. */
  onShown: (id: string) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const cloud = useRef<HTMLCanvasElement>(null);
  const haze = useRef<HTMLCanvasElement>(null);
  // The Unicorn scene (if enabled) takes over once it has loaded.
  const [live, setLive] = useState(false);

  const seed = useMemo(() => seedOf(spec.key), [spec.key]);
  const size =
    SIZES[
      spec.lite
        ? spec.tall
          ? "liteTall"
          : "liteWide"
        : spec.tall
          ? "tall"
          : "wide"
    ];
  const faint = useMemo<CSSProperties>(() => {
    const tiles = STAR_TILES.slice(0, spec.lite ? 3 : STAR_TILES.length);
    const pictures = tiles.map(({ tile, count }, i) =>
      encodeURIComponent(
        starTile(makeStars(seed + 101 * (i + 1), count, tile), tile)
      )
    );
    return {
      backgroundImage: pictures
        .map((svg) => `url("data:image/svg+xml,${svg}")`)
        .join(","),
      backgroundSize: tiles.map((t) => `${t.tile}px ${t.tile}px`).join(","),
    };
  }, [seed, spec.lite]);
  // Bright stars, placed one by one; a few of them with rays.
  const brights = useMemo(
    () =>
      spec.lite ? makeBrights(seed + 7, 12, 3) : makeBrights(seed + 7, 30, 6),
    [seed, spec.lite]
  );
  const variables = useMemo(() => {
    const [one, , three, , five] = regionColors(
      toneColors(spec.palette, "dark")
    );
    // Regions 2 and 4 stay near-black: the scene's open space.
    return {
      color1: labToHex(one),
      color2: "#03030a",
      color3: labToHex(three),
      color4: "#030207",
      color5: labToHex(five),
    };
  }, [spec.palette]);

  // Draw the clouds in short slices so the page never stalls. The sky goes
  // up as soon as the main picture is done. The thin haze is drawn after
  // that, fades in on its own, and is then folded into the main picture:
  // one layer less for the browser to put together on every frame.
  useEffect(() => {
    const el = root.current;
    const main = cloud.current;
    if (!el || !main) return;
    let alive = true;
    const still = () => alive;
    const options = {
      regions: sceneColors(el, spec.palette, spec.mode),
      mode: spec.mode,
      seed,
    };
    const thin = haze.current;
    if (thin) {
      // A fresh picture: the haze starts over.
      delete thin.dataset.drawn;
      delete thin.dataset.merged;
    }
    (async () => {
      // Light theme: the painted sky picture, moved by the same drift and
      // twinkle as the dark one. If it cannot load, the clouds are drawn.
      // A club's own colour pick is always drawn as clouds in those colours.
      if (spec.mode === "light" && !spec.themed) {
        const picture = await loadPicture(LIGHT_SKY);
        if (!alive) return;
        if (picture && drawCover(main, picture)) {
          if (thin) thin.dataset.merged = "true";
          onReady(spec.id);
          return;
        }
      }
      await paint(main, size.w, size.h, { ...options, layer: 0 }, still);
      if (!alive) return;
      onReady(spec.id);
      if (!thin) return;
      // Let the fade-in have the frames to itself first.
      await new Promise((done) => setTimeout(done, fadeMs() + 120));
      if (!alive) return;
      await paint(thin, size.hw, size.hh, { ...options, layer: 1 }, still);
      if (!alive) return;
      thin.dataset.drawn = "true";
      await faded(thin, HAZE_MS);
      if (!alive) return;
      main.getContext("2d")?.drawImage(thin, 0, 0, size.w, size.h);
      thin.dataset.merged = "true";
    })();
    return () => {
      alive = false;
    };
  }, [spec, seed, size, onReady]);

  return (
    <div
      ref={root}
      className="st-neb-scene"
      data-mode={spec.mode}
      data-themed={spec.themed}
      data-ready={ready}
      data-swap={swap}
      data-live={live}
      onTransitionEnd={(e) => {
        if (
          ready &&
          e.target === e.currentTarget &&
          e.propertyName === "opacity"
        )
          onShown(spec.id);
      }}
    >
      <canvas
        ref={cloud}
        width={size.w}
        height={size.h}
        className="st-neb-cloud st-neb-cloud--a"
      />
      {size.hw > 0 && (
        <canvas
          ref={haze}
          width={size.hw}
          height={size.hh}
          className="st-neb-cloud st-neb-cloud--b"
        />
      )}
      {/* Bright stars go under the faint ones, so the still layers (faint
          stars here; shades and grain in NebulaLayer) sit together on top
          and the browser can keep them as one. */}
      <div className="st-neb-glints">
        {brights.map((b, i) => (
          <i
            key={i}
            className="st-neb-star"
            data-flare={b.flare}
            style={
              {
                left: `${(b.x * 100).toFixed(2)}%`,
                top: `${(b.y * 100).toFixed(2)}%`,
                "--r": `${b.r.toFixed(2)}px`,
                // One way of the alternating twinkle: half a round. Written
                // out in full, so every star stays exactly on the beat.
                "--t": `${+(b.period / 2).toFixed(4)}s`,
                "--n": b.steps,
                "--d": `${+b.delay.toFixed(4)}s`,
                "--c": starRgb(b.warm),
              } as CSSProperties
            }
          />
        ))}
      </div>
      <div className="st-neb-sky" style={faint} />
      {USE_UNICORN && spec.mode === "dark" && (
        <NebulaLive
          variables={variables}
          onLoad={() => setLive(true)}
          onError={() => setLive(false)}
        />
      )}
    </div>
  );
}

/**
 * The five region colours for a sky: from the poster, unless the stylesheet
 * pins some with `--neb-color-1` … `--neb-color-5`.
 */
function sceneColors(el: Element, palette: string[], mode: Mode): Lab[] {
  const style = getComputedStyle(el);
  let ctx: CanvasRenderingContext2D | null = null;
  return regionColors(toneColors(palette, mode)).map((colour, i) => {
    const pinned = style.getPropertyValue(`--neb-color-${i + 1}`).trim();
    if (!pinned) return colour;
    // Let the browser read the CSS colour, whatever its notation.
    ctx ??= document
      .createElement("canvas")
      .getContext("2d", { willReadFrequently: true });
    if (!ctx) return colour;
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = "#000";
    ctx.fillStyle = pinned;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    return srgbToOklab(r, g, b);
  });
}

/** Load a picture from our own site; null if it cannot be read. */
function loadPicture(src: string) {
  return new Promise<HTMLImageElement | null>((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

/** Fill `canvas` with `image`, cropped to cover it (like object-fit: cover). */
function drawCover(canvas: HTMLCanvasElement, image: HTMLImageElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx || !image.naturalWidth || !image.naturalHeight) return false;
  const scale = Math.max(
    canvas.width / image.naturalWidth,
    canvas.height / image.naturalHeight
  );
  const w = image.naturalWidth * scale;
  const h = image.naturalHeight * scale;
  ctx.imageSmoothingQuality = "high";
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  // The picture carries film grain of its own. Going down to a smaller
  // picture and back up averages it away and keeps the soft clouds.
  const soft = document.createElement("canvas");
  soft.width = Math.max(1, Math.round(image.naturalWidth / 3));
  soft.height = Math.max(1, Math.round(image.naturalHeight / 3));
  const small = soft.getContext("2d");
  if (small) {
    small.imageSmoothingQuality = "high";
    small.drawImage(image, 0, 0, soft.width, soft.height);
  }
  ctx.drawImage(
    small ? soft : image,
    (canvas.width - w) / 2,
    (canvas.height - h) / 2,
    w,
    h
  );
  return true;
}

/** Draw one cloud picture, a few rows at a time. */
function paint(
  canvas: HTMLCanvasElement,
  w: number,
  h: number,
  options: NebulaOptions,
  alive: () => boolean
) {
  return new Promise<void>((resolve) => {
    const ctx = canvas.getContext("2d");
    if (!ctx) return resolve();
    const image = ctx.createImageData(w, h);
    const nebula = createNebula(w, h, options);
    // Between slices the browser gets a turn (input, frames). A message is a
    // task like a timer's, without a timer's 4ms minimum wait.
    const turn = new MessageChannel();
    const finish = () => {
      turn.port1.close();
      resolve();
    };
    let y = 0;
    turn.port1.onmessage = () => {
      if (!alive()) return finish();
      const started = performance.now();
      do {
        const next = Math.min(h, y + 2);
        nebula.rows(image.data, y, next);
        y = next;
      } while (y < h && performance.now() - started < SLICE_MS);
      if (y < h) return turn.port2.postMessage(0);
      ctx.putImageData(image, 0, 0);
      finish();
    };
    turn.port2.postMessage(0);
  });
}

/**
 * Resolves once `el` has faded: its opacity transition ended. The timer is
 * the backstop for a fade that never ran.
 */
function faded(el: HTMLElement, ms: number) {
  return new Promise<void>((resolve) => {
    function end(e: TransitionEvent) {
      if (e.target === el && e.propertyName === "opacity") done();
    }
    function done() {
      clearTimeout(timer);
      el.removeEventListener("transitionend", end);
      resolve();
    }
    const timer = setTimeout(done, ms + BACKSTOP_MS);
    el.addEventListener("transitionend", end);
  });
}
