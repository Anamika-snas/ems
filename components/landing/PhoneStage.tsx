"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { Pause, Play } from "lucide-react";
import track from "./phone-track.json";
import "./stage.css";

export type StageScreen = {
  key: string;
  label: string;
  line: string;
  node: ReactNode;
};

type Props = {
  screens: StageScreen[];
  /** Headline, pitch and actions: sits in front of the phone. */
  children: ReactNode;
};

// The reference frame the track was measured in (the Unicorn canvas).
const REF_W = 1440;
// The phone screen's natural size (iPhone Pro Max ratio).
const SW = 390;
const SH = 844;
const SLIDE_MS = 3800;
// Video time at which the screen wakes.
const WAKE_S = 1.4;
// Video time at which the sharp 2x still starts to fade in. The camera has all
// but settled by then, so the swap reads as the picture coming into focus.
const HERO_S = 8.1;
// The baked video runs at 60 fps; the table below has one matrix per frame.
const VIDEO_FPS = 60;
const TRACK_FPS = track.fps;
const Q = track.q as number[][];
const Q_LAST = Q.length - 1;

/** Corner quad (8 numbers) at scene time t, interpolated between samples. */
function quadAt(t: number): number[] {
  const f = Math.min(Math.max(t * TRACK_FPS, 0), Q_LAST);
  const i = Math.floor(f);
  const j = Math.min(i + 1, Q_LAST);
  const u = f - i;
  const a = Q[i];
  const b = Q[j];
  return a.map((v, k) => v + (b[k] - v) * u);
}

/** matrix3d that maps the SWxSH screen onto the quad (a homography). */
function matrixFor(q: number[]): string {
  // Grow the quad ~1px so the glass edge never shows a seam.
  const cx = (q[0] + q[2] + q[4] + q[6]) / 4;
  const cy = (q[1] + q[3] + q[5] + q[7]) / 4;
  const p = q.slice();
  for (let k = 0; k < 8; k += 2) {
    const dx = p[k] - cx;
    const dy = p[k + 1] - cy;
    const d = Math.hypot(dx, dy) || 1;
    p[k] += (dx / d) * 1.2;
    p[k + 1] += (dy / d) * 1.2;
  }
  const src = [0, 0, SW, 0, SW, SH, 0, SH];
  // Solve the 8x8 system for h0..h7 (h8 = 1).
  const A: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const x = src[i * 2];
    const y = src[i * 2 + 1];
    const X = p[i * 2];
    const Y = p[i * 2 + 1];
    A.push([x, y, 1, 0, 0, 0, -X * x, -X * y, X]);
    A.push([0, 0, 0, x, y, 1, -Y * x, -Y * y, Y]);
  }
  for (let c = 0; c < 8; c++) {
    let m = c;
    for (let r = c + 1; r < 8; r++) {
      if (Math.abs(A[r][c]) > Math.abs(A[m][c])) m = r;
    }
    [A[c], A[m]] = [A[m], A[c]];
    for (let r = 0; r < 8; r++) {
      if (r === c) continue;
      const f = A[r][c] / A[c][c];
      for (let k = c; k < 9; k++) A[r][k] -= f * A[c][k];
    }
  }
  const h = A.map((row, i) => row[8] / row[i]);
  const n = (v: number) => v.toFixed(8);
  return `matrix3d(${n(h[0])},${n(h[3])},0,${n(h[6])},${n(h[1])},${n(h[4])},0,${n(h[7])},0,0,1,0,${n(h[2])},${n(h[5])},0,1)`;
}

// One matrix per video frame, built on first use (never on the server).
const FRAMES = Math.floor((Q_LAST / TRACK_FPS) * VIDEO_FPS);
let MATRICES: string[] | null = null;
function matrixAt(t: number): string {
  if (!MATRICES) {
    MATRICES = [];
    for (let j = 0; j <= FRAMES; j++) {
      MATRICES.push(matrixFor(quadAt(j / VIDEO_FPS)));
    }
  }
  const j = Math.min(Math.max(Math.round(t * VIDEO_FPS), 0), FRAMES);
  return MATRICES[j];
}
const FINAL_MATRIX = matrixFor(Q[Q_LAST]);

/**
 * The landing hero. A Unicorn Studio camera move plays behind everything
 * (phone floating in haze, push in, front pose); the live EMS screens are pinned
 * to the phone glass with a per-frame homography so they ride the camera
 * exactly. Text sits in front. Everything that moves is a transform or
 * opacity; nothing follows the pointer.
 */
export function PhoneStage({ screens, children }: Props) {
  const stageRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  const slidesRef = useRef<HTMLDivElement>(null);

  const [still, setStill] = useState(false);
  const [awake, setAwake] = useState(false);
  const [on, setOn] = useState(0);
  const [prev, setPrev] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(false);

  const onRef = useRef(0);
  const prevTimer = useRef(0);
  const count = screens.length;

  // Show screen i; the one it replaces stays underneath until i is opaque.
  const go = useCallback((i: number) => {
    if (i === onRef.current) return;
    setPrev(onRef.current);
    onRef.current = i;
    setOn(i);
    window.clearTimeout(prevTimer.current);
    prevTimer.current = window.setTimeout(() => setPrev(null), 800);
  }, []);
  useEffect(() => () => window.clearTimeout(prevTimer.current), []);

  // Scale the 1440x900 reference frame to the stage's real width.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const fit = () =>
      stage.style.setProperty("--k", String(stage.clientWidth / REF_W));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(stage);
    return () => ro.disconnect();
  }, []);

  // Work out each slide's pan: the scrollable region slides up while it shows.
  useEffect(() => {
    const host = slidesRef.current;
    if (!host) return;
    host.querySelectorAll<HTMLElement>(".ps-slide").forEach((slide) => {
      let best: HTMLElement | null = null;
      let bestH = 0;
      slide.querySelectorAll<HTMLElement>("*").forEach((el) => {
        if (getComputedStyle(el).overflowY !== "hidden") return;
        const room = el.scrollHeight - el.clientHeight;
        if (room > 24 && el.clientHeight > bestH) {
          best = el;
          bestH = el.clientHeight;
        }
      });
      if (best) {
        const el = best as HTMLElement;
        const room = Math.min(el.scrollHeight - el.clientHeight, 360);
        el.classList.add("ps-pan");
        el.style.setProperty("--pan", `-${room}px`);
      }
    });
  }, []);

  // The video drives the screen transform, frame by frame.
  useEffect(() => {
    const video = videoRef.current;
    const screen = screenRef.current;
    if (!video || !screen) return;

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const conn = (
      navigator as Navigator & { connection?: { saveData?: boolean } }
    ).connection;
    setReduced(mq.matches);

    const showHero = () => {
      screen.style.transform = FINAL_MATRIX;
      screen.style.opacity = "1";
      setStill(true);
      setAwake(true);
    };
    if (mq.matches || conn?.saveData) {
      showHero();
      return;
    }

    let stopped = false;
    let woke = false;
    let sharp = false;
    let raf = 0;
    const apply = (t: number) => {
      screen.style.transform = matrixAt(t);
      if (!woke && t >= WAKE_S) {
        woke = true;
        setAwake(true);
      }
      if (!sharp && t >= HERO_S) {
        sharp = true;
        setStill(true);
      }
    };
    const withRvfc = "requestVideoFrameCallback" in video;
    const onFrame = (_now: number, meta?: VideoFrameCallbackMetadata) => {
      if (stopped) return;
      apply(meta ? meta.mediaTime : video.currentTime);
      if (withRvfc) video.requestVideoFrameCallback(onFrame);
      else raf = requestAnimationFrame(() => onFrame(0));
    };
    const finish = () => {
      stopped = true;
      showHero();
    };
    video.addEventListener("ended", finish);
    video.addEventListener("error", finish);
    // Black glass sits over the render's own screen from the first paint.
    screen.style.transform = matrixAt(0);
    screen.style.opacity = "1";
    if (withRvfc) video.requestVideoFrameCallback(onFrame);
    else raf = requestAnimationFrame(() => onFrame(0));
    video.play().catch(finish);

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      video.removeEventListener("ended", finish);
      video.removeEventListener("error", finish);
    };
  }, []);

  // Advance the tour while the screen is awake, visible and not paused.
  useEffect(() => {
    if (!awake || paused || reduced) return;
    let id = 0;
    const arm = () => {
      id = window.setTimeout(() => go((on + 1) % count), SLIDE_MS);
    };
    const onVis = () => {
      window.clearTimeout(id);
      if (!document.hidden) arm();
    };
    if (!document.hidden) arm();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearTimeout(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [awake, paused, reduced, on, count, go]);

  const toggle = () => setPaused((p) => !p);
  const pauseLabel = paused ? "Resume the tour" : "Pause the tour";
  const pauseIcon = paused ? (
    <Play size={14} fill="currentColor" strokeWidth={1.5} />
  ) : (
    <Pause size={14} fill="currentColor" strokeWidth={1.5} />
  );
  const index = {
    ["--i" as string]: on,
    ["--n" as string]: count,
  } as CSSProperties;

  return (
    <div className={`ps${awake ? " is-awake" : ""}`}>
      <div ref={stageRef} className="ps-stage">
        <video
          ref={videoRef}
          className="ps-video"
          src="/landing/phone-intro.mp4"
          poster="/landing/phone-start.webp"
          muted
          playsInline
          preload="auto"
          aria-hidden
          tabIndex={-1}
        />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          className="ps-still"
          src="/landing/phone-hero.webp"
          alt=""
          aria-hidden
          decoding="async"
          data-on={still ? "" : undefined}
        />
        <div className="ps-ref" aria-hidden>
          <div ref={screenRef} className="ps-screen">
            <div className="ps-ui">
              <div ref={slidesRef} className="ps-slides">
                {screens.map((s, i) => (
                  <div
                    key={s.key}
                    className="ps-slide"
                    data-s={i === on ? "on" : i === prev ? "prev" : undefined}
                  >
                    {s.node}
                  </div>
                ))}
              </div>
              <div className="ps-island" />
            </div>
            <div className="ps-gloss" />
            <div className="ps-edge" />
          </div>
        </div>
      </div>

      <div className="ps-scrim" aria-hidden />

      <div className="ps-copy">
        <div className="ps-grid">
          <div className="ps-text">{children}</div>

          <nav className="ps-index" aria-label="What is inside EMS">
            <div className="ps-index-rail" style={index}>
              <ol className="ps-index-list">
                {screens.map((s, i) => (
                  <li key={s.key}>
                    <button
                      type="button"
                      className="ps-index-item"
                      aria-current={i === on ? "true" : undefined}
                      onClick={() => go(i)}
                    >
                      {s.label}
                    </button>
                  </li>
                ))}
              </ol>
              <span className="ps-index-mark" aria-hidden />
            </div>
            <div className="ps-index-foot">
              <p className="ps-index-line" key={on}>
                {screens[on]?.line}
              </p>
              <button
                type="button"
                className="ps-pause"
                onClick={toggle}
                aria-label={pauseLabel}
              >
                {pauseIcon}
                <span>{paused ? "Play" : "Pause"}</span>
              </button>
            </div>
          </nav>

          <div className="ps-cap">
            <div className="ps-cap-text">
              <span className="ps-cap-label">{screens[on]?.label}</span>
              <span className="ps-cap-line" key={on}>
                {screens[on]?.line}
              </span>
            </div>
            <div className="ps-segs" role="tablist" aria-label="Screens">
              {screens.map((s, i) => (
                <button
                  key={s.key}
                  type="button"
                  role="tab"
                  aria-selected={i === on}
                  aria-label={s.label}
                  className="ps-seg"
                  onClick={() => go(i)}
                />
              ))}
              <button
                type="button"
                className="ps-pause ps-pause--cap"
                onClick={toggle}
                aria-label={pauseLabel}
              >
                {pauseIcon}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
