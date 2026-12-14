"use client";

import { useEffect, useRef } from "react";
import { renderMesh, type Lab } from "@/lib/utils/mesh";

/**
 * A drifting 5-point mesh gradient on a small canvas. Low resolution on
 * purpose: the browser's smooth upscale is the blur, and it redraws in about
 * a millisecond. Colours glide to new values; motion stops when the tab is
 * hidden, the canvas is off screen, `paused`, or reduced motion is on (one
 * still frame per colour change).
 */
export function MeshCanvas({
  colors,
  width = 160,
  height = 96,
  fps = 30,
  paused = false,
  className,
  onReady,
}: {
  colors: Lab[];
  width?: number;
  height?: number;
  fps?: number;
  paused?: boolean;
  className?: string;
  onReady?: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const target = useRef<Lab[]>(colors);
  const pausedRef = useRef(paused);
  const ready = useRef(onReady);
  const wake = useRef<() => void>(() => {});

  // Latest props, read by the animation loop.
  useEffect(() => {
    target.current = colors;
    pausedRef.current = paused;
    ready.current = onReady;
    wake.current();
  }, [colors, paused, onReady]);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const img = ctx.createImageData(width, height);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const frameMs = 1000 / fps;

    let cur: Lab[] = target.current.map((c) => [...c] as Lab);
    let raf = 0;
    let last = 0;
    let clock = 0; // animation seconds; freezes while hidden/reduced
    let first = true;
    let visible = true;

    const draw = () => {
      renderMesh(img.data, width, height, cur, clock, true);
      ctx.putImageData(img, 0, 0);
      if (first) {
        first = false;
        el.classList.add("is-ready");
        ready.current?.();
      }
    };

    const settled = () =>
      cur.length === target.current.length &&
      cur.every((c, i) =>
        c.every((v, j) => Math.abs(v - target.current[i][j]) < 0.0005)
      );

    const tick = (now: number) => {
      raf = 0;
      if (last && now - last < frameMs) {
        raf = requestAnimationFrame(tick);
        return;
      }
      const dt = last ? Math.min((now - last) / 1000, 0.25) : 0;
      last = now;

      const goal = target.current;
      if (cur.length !== goal.length) cur = goal.map((c) => [...c] as Lab);
      // Ease toward the goal colours (~0.7 s), or snap if motion is reduced.
      const k = reduce.matches ? 1 : 1 - Math.exp(-dt * 4.5);
      for (let i = 0; i < cur.length; i++)
        for (let j = 0; j < 3; j++) cur[i][j] += (goal[i][j] - cur[i][j]) * k;

      if (!reduce.matches) clock += dt;
      draw();

      if (reduce.matches && settled()) return;
      if (pausedRef.current || !visible || document.hidden) return;
      raf = requestAnimationFrame(tick);
    };

    const start = () => {
      if (raf || pausedRef.current || !visible || document.hidden) return;
      last = 0;
      raf = requestAnimationFrame(tick);
    };
    wake.current = start;

    const onVisibility = () => {
      if (document.hidden) {
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
      } else start();
    };
    document.addEventListener("visibilitychange", onVisibility);
    reduce.addEventListener("change", start);

    // Don't burn frames while scrolled away from it.
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) start();
      else {
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
      }
    });
    io.observe(el);

    start();
    return () => {
      wake.current = () => {};
      if (raf) cancelAnimationFrame(raf);
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      reduce.removeEventListener("change", start);
    };
  }, [width, height, fps]);

  return (
    <canvas
      ref={canvas}
      width={width}
      height={height}
      className={className}
      aria-hidden
    />
  );
}
