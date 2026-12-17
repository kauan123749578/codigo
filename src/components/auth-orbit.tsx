"use client";

import { useEffect, useRef } from "react";
import { bindVisibilityRaf } from "@/lib/raf-visibility";

type Dot = { x: number; y: number; base: number; r: number; phase: number };
type Dust = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  a: number;
  tw: number;
  tws: number;
  rot: number;
  spikes: boolean;
  drift: number;
};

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

/** Poeira / mini-estrelas no fundo preto do auth */
export function AuthDust({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const parent = canvas.parentElement;
    if (!parent) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    let W = 0;
    let H = 0;
    const stars: Dust[] = [];
    const mouse = { x: -9999, y: -9999, active: false };

    function spawn(): Dust {
      const edge = Math.random() > 0.35;
      let x = Math.random() * W;
      let y = Math.random() * H;
      if (edge) {
        const side = Math.floor(Math.random() * 4);
        if (side === 0) {
          x = Math.random() * W;
          y = Math.random() * H * 0.22;
        } else if (side === 1) {
          x = Math.random() * W;
          y = H * (0.72 + Math.random() * 0.28);
        } else if (side === 2) {
          x = Math.random() * W * 0.22;
          y = Math.random() * H;
        } else {
          x = W * (0.78 + Math.random() * 0.22);
          y = Math.random() * H;
        }
      }
      return {
        x,
        y,
        vx: (Math.random() - 0.5) * 0.22,
        vy: (Math.random() - 0.5) * 0.22,
        size: 0.35 + Math.random() * 0.9,
        a: 0.2 + Math.random() * 0.45,
        tw: Math.random() * Math.PI * 2,
        tws: 0.02 + Math.random() * 0.04,
        rot: Math.random() * Math.PI,
        spikes: Math.random() > 0.58,
        drift: 0.08 + Math.random() * 0.18,
      };
    }

    function drawMini(x: number, y: number, size: number, rot: number, alpha: number, spikes: boolean) {
      ctx!.save();
      ctx!.translate(x, y);
      ctx!.rotate(rot);
      ctx!.globalAlpha = alpha;
      if (spikes) {
        ctx!.beginPath();
        for (let i = 0; i < 8; i++) {
          const ang = (i * Math.PI) / 4;
          const r = i % 2 === 0 ? size : size * 0.28;
          const px = Math.cos(ang) * r;
          const py = Math.sin(ang) * r;
          if (i === 0) ctx!.moveTo(px, py);
          else ctx!.lineTo(px, py);
        }
        ctx!.closePath();
        ctx!.fillStyle = "#fff";
        ctx!.fill();
      } else {
        const g = ctx!.createRadialGradient(0, 0, 0, 0, 0, size * 2.2);
        g.addColorStop(0, "rgba(255,255,255,1)");
        g.addColorStop(0.35, "rgba(255,255,255,0.55)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx!.beginPath();
        ctx!.fillStyle = g;
        ctx!.arc(0, 0, size * 2.2, 0, Math.PI * 2);
        ctx!.fill();
        ctx!.beginPath();
        ctx!.fillStyle = "#fff";
        ctx!.arc(0, 0, Math.max(0.45, size * 0.35), 0, Math.PI * 2);
        ctx!.fill();
      }
      ctx!.restore();
    }

    function resize() {
      const rect = parent!.getBoundingClientRect();
      W = Math.max(320, Math.floor(rect.width));
      H = Math.max(320, Math.floor(rect.height));
      canvas!.width = Math.floor(W * dpr);
      canvas!.height = Math.floor(H * dpr);
      canvas!.style.width = `${W}px`;
      canvas!.style.height = `${H}px`;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = W < 500 ? 48 : 72;
      if (!stars.length) {
        for (let i = 0; i < n; i++) stars.push(spawn());
      }
    }

    function onMove(e: PointerEvent) {
      const r = parent!.getBoundingClientRect();
      mouse.x = e.clientX - r.left;
      mouse.y = e.clientY - r.top;
      mouse.active = true;
    }
    function onLeave() {
      mouse.active = false;
    }

    function tick() {
      ctx!.clearRect(0, 0, W, H);
      for (const s of stars) {
        s.tw += s.tws;
        s.rot += s.tws * 0.15;
        if (mouse.active) {
          const dx = s.x - mouse.x;
          const dy = s.y - mouse.y;
          const dist = Math.sqrt(dx * dx + dy * dy) || 1;
          if (dist < 140) {
            const force = (1 - dist / 140) * 0.35;
            s.vx += (dx / dist) * force * 0.15;
            s.vy += (dy / dist) * force * 0.15;
          }
        }
        s.vx *= 0.985;
        s.vy *= 0.985;
        s.x += s.vx + Math.sin(s.tw) * s.drift;
        s.y += s.vy + Math.cos(s.tw * 0.85) * s.drift * 0.75;
        if (s.x < -8) s.x = W + 8;
        if (s.x > W + 8) s.x = -8;
        if (s.y < -8) s.y = H + 8;
        if (s.y > H + 8) s.y = -8;
        const twinkle = 0.45 + 0.55 * Math.abs(Math.sin(s.tw));
        drawMini(
          s.x,
          s.y,
          s.size * (0.75 + twinkle * 0.35),
          s.rot,
          s.a * twinkle,
          s.spikes
        );
      }
    }

    resize();
    parent.addEventListener("pointermove", onMove);
    parent.addEventListener("pointerleave", onLeave);
    window.addEventListener("resize", resize);
    const stop = bindVisibilityRaf({ tick });

    return () => {
      stop();
      parent.removeEventListener("pointermove", onMove);
      parent.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <canvas
      ref={ref}
      className={`pointer-events-none absolute inset-0 h-full w-full ${className}`}
      aria-hidden
    />
  );
}
