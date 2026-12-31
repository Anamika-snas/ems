"use client";

import { useEffect, useRef } from "react";

interface NodePoint {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  cluster: number;
  phase: number;
}

/**
 * Soft lavender gradient + square dot grid + subtle animated plexus network
 * mesh rendered behind the /clubs directory page. Adapts automatically to
 * light and dark themes and respects prefers-reduced-motion.
 */
export function ClubsNetworkBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = 0;
    let isDark = document.documentElement.classList.contains("dark");
    let nodes: NodePoint[] = [];

    const seedNodes = () => {
      const count = Math.min(
        72,
        Math.max(44, Math.round((width * height) / 20000))
      );
      const list: NodePoint[] = [];
      for (let i = 0; i < count; i++) {
        // Cluster ~60% of nodes into two airy diagonal ribbons through the center
        // (matching the radiating wireframe mesh feel) and scatter the rest gently.
        let x: number;
        let y: number;
        let cluster = 0;
        if (i < count * 0.42) {
          cluster = 1;
          const angle = Math.random() * Math.PI * 2;
          const radius =
            Math.pow(Math.random(), 0.72) * Math.min(width, height) * 0.34;
          x = width * 0.5 + Math.cos(angle) * radius * 1.15;
          y = height * 0.34 + Math.sin(angle) * radius * 0.85;
        } else if (i < count * 0.68) {
          cluster = 2;
          const angle = Math.random() * Math.PI * 2;
          const radius =
            Math.pow(Math.random(), 0.78) * Math.min(width, height) * 0.28;
          x = width * 0.64 + Math.cos(angle) * radius * 1.2;
          y = height * 0.66 + Math.sin(angle) * radius * 0.9;
        } else {
          x = Math.random() * width;
          y = Math.random() * height;
        }
        const speed = reduceMotion ? 0 : 0.14 + Math.random() * 0.18;
        const dir = Math.random() * Math.PI * 2;
        list.push({
          x,
          y,
          vx: Math.cos(dir) * speed,
          vy: Math.sin(dir) * speed,
          r: 1.6 + Math.random() * 2.2,
          cluster,
          phase: Math.random() * Math.PI * 2,
        });
      }
      nodes = list;
    };

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      seedNodes();
    };

    const draw = (time: number) => {
      ctx.clearRect(0, 0, width, height);
      const t = time * 0.001;

      const maxDist = Math.min(230, Math.max(150, width * 0.16));
      const maxDistSq = maxDist * maxDist;

      // Update positions gently within soft viewport bounds
      if (!reduceMotion) {
        for (const n of nodes) {
          n.x += n.vx;
          n.y += n.vy;
          if (n.x < -40) n.x = width + 40;
          if (n.x > width + 40) n.x = -40;
          if (n.y < -40) n.y = height + 40;
          if (n.y > height + 40) n.y = -40;
        }
      }

      // Draw subtle radial wireframe lines connecting neighboring vertices
      ctx.lineWidth = 0.85;
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const dSq = dx * dx + dy * dy;
          if (dSq > maxDistSq) continue;
          const strength = 1 - Math.sqrt(dSq) / maxDist;
          const boost = a.cluster > 0 && a.cluster === b.cluster ? 1.25 : 0.72;
          const alpha = Math.min(
            isDark ? 0.34 : 0.28,
            strength * strength * (isDark ? 0.32 : 0.26) * boost
          );
          if (alpha < 0.015) continue;
          ctx.strokeStyle = isDark
            ? `rgba(155, 138, 255, ${alpha.toFixed(3)})`
            : `rgba(99, 86, 206, ${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }

      // Draw translucent glowing vertex nodes
      for (const n of nodes) {
        const pulse = reduceMotion
          ? 1
          : 0.82 + 0.18 * Math.sin(t * 1.4 + n.phase);
        const haloAlpha = (isDark ? 0.22 : 0.16) * pulse;
        const coreAlpha = (isDark ? 0.62 : 0.44) * pulse;

        ctx.fillStyle = isDark
          ? `rgba(167, 152, 255, ${haloAlpha.toFixed(3)})`
          : `rgba(104, 92, 212, ${haloAlpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r * 2.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = isDark
          ? `rgba(196, 185, 255, ${coreAlpha.toFixed(3)})`
          : `rgba(88, 76, 198, ${coreAlpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r * 0.9, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!reduceMotion) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    const observer = new MutationObserver(() => {
      const nextDark = document.documentElement.classList.contains("dark");
      if (nextDark !== isDark) {
        isDark = nextDark;
        if (reduceMotion) draw(0);
      }
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    resize();
    if (reduceMotion) {
      draw(0);
    } else {
      rafId = window.requestAnimationFrame(draw);
    }

    const onResize = () => {
      resize();
      if (reduceMotion) draw(0);
    };
    window.addEventListener("resize", onResize, { passive: true });

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
      observer.disconnect();
    };
  }, []);

  return (
    <div
      aria-hidden
      data-testid="clubs-network-background"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {/* Base soft lavender / periwinkle atmospheric wash (deep violet in dark mode) */}
      <div className="absolute inset-0 bg-[linear-gradient(155deg,#e9e7ff_0%,#dedbff_42%,#eceaff_76%,#f3f1ff_100%)] dark:bg-[linear-gradient(155deg,#0d0c16_0%,#141226_46%,#100e1c_78%,#0a0a10_100%)]" />

      {/* Soft radial violet highlights for depth */}
      <div className="absolute inset-0 bg-[radial-gradient(60%_55%_at_50%_28%,rgba(124,110,245,0.22),transparent_70%),radial-gradient(45%_45%_at_82%_72%,rgba(139,124,246,0.16),transparent_68%),radial-gradient(40%_40%_at_18%_62%,rgba(165,155,255,0.18),transparent_65%)] dark:bg-[radial-gradient(60%_55%_at_50%_28%,rgba(124,110,245,0.18),transparent_70%),radial-gradient(45%_45%_at_82%_72%,rgba(107,92,231,0.14),transparent_68%),radial-gradient(40%_40%_at_18%_62%,rgba(90,78,200,0.12),transparent_65%)]" />

      {/* Translucent animated plexus / node network mesh */}
      <canvas ref={canvasRef} className="absolute inset-0 size-full" />

      {/* Crisp repeating square-dot grid matching the reference screenshot */}
      <div
        className="absolute inset-0 bg-[length:40px_40px] opacity-90 dark:hidden"
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='40' height='40' viewBox='0 0 40 40'%3E%3Crect x='0' y='0' width='3.5' height='3.5' rx='0.6' fill='rgba(116,102,236,0.42)'/%3E%3C/svg%3E\")",
        }}
      />
      <div
        className="absolute inset-0 hidden bg-[length:40px_40px] opacity-85 dark:block"
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='40' height='40' viewBox='0 0 40 40'%3E%3Crect x='0' y='0' width='3.5' height='3.5' rx='0.6' fill='rgba(164,150,255,0.32)'/%3E%3C/svg%3E\")",
        }}
      />
    </div>
  );
}
