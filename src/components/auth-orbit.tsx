"use client";

import { useEffect, useRef } from "react";
import { bindVisibilityRaf } from "@/lib/raf-visibility";

type Dot = { x: number; y: number; base: number; r: number; phase: number };
/** Estrela de 4 pontas côncavas + halftone — igual ao login Viralyze */
function buildStarPath(cx: number, cy: number, size: number) {
  const tip = size * 0.48;
  const mid = size * 0.17;
  const path = new Path2D();
  path.moveTo(cx, cy - tip);
  path.bezierCurveTo(cx + mid * 0.35, cy - mid, cx + mid, cy - mid * 0.35, cx + tip, cy);
  path.bezierCurveTo(cx + mid, cy + mid * 0.35, cx + mid * 0.35, cy + mid, cx, cy + tip);
  path.bezierCurveTo(cx - mid * 0.35, cy + mid, cx - mid, cy + mid * 0.35, cx - tip, cy);
  path.bezierCurveTo(cx - mid, cy - mid * 0.35, cx - mid * 0.35, cy - mid, cx, cy - tip);
  path.closePath();
  return path;
}

export function AuthOrbit({ className = "" }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    let W = 0;
    let H = 0;
    let t = 0;
    let last = performance.now();
    let dots: Dot[] = [];
    let starPath: Path2D | null = null;

    function rebuildDots() {
      const cx = W * 0.5;
      const cy = H * 0.5;
      const size = Math.min(W, H) * 0.92;
      starPath = buildStarPath(cx, cy, size);

      // step maior = menos dots / menos CPU no mobile
      const step = Math.min(W, H) < 320 ? 4.4 : 3.4;
      const hit = document.createElement("canvas").getContext("2d");
      dots = [];
      if (!hit || !starPath) return;

      for (let y = cy - size * 0.5; y <= cy + size * 0.5; y += step) {
        for (let x = cx - size * 0.5; x <= cx + size * 0.5; x += step) {
          const ox = ((Math.floor(y / step) % 2) * step) * 0.5;
          const px = x + ox;
          const py = y;
          if (!hit.isPointInPath(starPath, px, py)) continue;

          const nx = (px - cx) / (size * 0.5);
          const ny = (py - cy) / (size * 0.5);
          const lit = Math.max(0, -nx * 0.55 - ny * 0.75 + 0.35);
          const edge =
            1 -
            Math.min(
              1,
              Math.hypot(nx, ny) * 0.55 + Math.abs(Math.abs(nx) - Math.abs(ny)) * 0.15
            );

          dots.push({
            x: px,
            y: py,
            base: 0.22 + lit * 0.55 + edge * 0.2,
            r: 0.75 + lit * 0.85,
            phase: (px * 0.07 + py * 0.05) % (Math.PI * 2),
          });
        }
      }
    }

    function resize() {
      const stage = canvas!.parentElement;
      const css = Math.max(240, Math.min(stage ? stage.clientWidth : 480, 480));
      W = css;
      H = css;
      canvas!.style.width = `${css}px`;
      canvas!.style.height = `${css}px`;
      canvas!.width = Math.floor(css * dpr);
      canvas!.height = Math.floor(css * dpr);
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      rebuildDots();
    }

    function draw(now: number) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!reduce) t += dt;

      const pulse = reduce ? 1 : 0.92 + 0.08 * Math.sin(t * 0.65);
      ctx!.clearRect(0, 0, W, H);

      const cx = W * 0.5;
      const cy = H * 0.5;
      const g = ctx!.createRadialGradient(cx, cy, 4, cx, cy, W * 0.48);
      g.addColorStop(0, `rgba(255,255,255,${0.1 * pulse})`);
      g.addColorStop(0.45, `rgba(255,255,255,${0.03 * pulse})`);
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx!.fillStyle = g;
      ctx!.fillRect(0, 0, W, H);

      for (const d of dots) {
        const shimmer = reduce ? 1 : 0.88 + 0.12 * Math.sin(t * 1.1 + d.phase);
        const a = Math.min(1, d.base * pulse * shimmer);
        ctx!.beginPath();
        ctx!.fillStyle = `rgba(255,255,255,${a})`;
        ctx!.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx!.fill();
      }
    }

    const onResize = () => resize();
    resize();
    window.addEventListener("resize", onResize);

    if (reduce) {
      draw(performance.now());
      return () => window.removeEventListener("resize", onResize);
    }

    const stop = bindVisibilityRaf({ tick: draw });
    return () => {
      stop();
      window.removeEventListener("resize", onResize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className={`block h-full w-full ${className}`}
      width={640}
      height={640}
      aria-hidden
    />
  );
}

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const pixelRatio = () => Math.min(window.devicePixelRatio || 1, 2);

/** Gerador determinístico: o desenho não muda a cada resize. */
function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

/** Poeira estelar discreta no painel preto. */
export function AuthDust() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const rand = seeded(31);
    const dots = Array.from({ length: 90 }, () => ({
      x: rand(),
      y: rand(),
      r: 0.35 + rand() * 0.85,
      a: 0.1 + rand() * 0.3,
      speed: 0.002 + rand() * 0.006, // fração da altura por segundo
      phase: rand() * Math.PI * 2,
    }));
    let width = 0;
    let height = 0;
    let time = 0;
    let last = performance.now();

    function paint() {
      ctx!.clearRect(0, 0, width, height);
      ctx!.fillStyle = "#fff";
      for (const d of dots) {
        ctx!.globalAlpha = d.a * (0.65 + 0.35 * Math.sin(time * 0.8 + d.phase));
        ctx!.beginPath();
        ctx!.arc(d.x * width, d.y * height, d.r, 0, Math.PI * 2);
        ctx!.fill();
      }
    }

    const observer = new ResizeObserver(() => {
      const dpr = pixelRatio();
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      paint();
    });
    observer.observe(canvas);

    const stop = reducedMotion()
      ? () => undefined
      : bindVisibilityRaf({
          tick: (now) => {
            const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
            last = now;
            time += dt;
            for (const d of dots) d.y = (d.y - d.speed * dt + 1) % 1;
            paint();
          },
        });

    return () => {
      stop();
      observer.disconnect();
    };
  }, []);

  return <canvas ref={ref} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden />;
}
