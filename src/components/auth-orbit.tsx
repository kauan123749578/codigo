"use client";

import { useEffect, useRef } from "react";
import brandPaths from "@/lib/brand-paths.json";
import { bindVisibilityRaf } from "@/lib/raf-visibility";

const BRANDS = [
  "telegram",
  "facebook",
  "whatsapp",
  "discord",
  "google",
  "instagram",
  "tiktok",
  "x",
] as const;

/** radianos por segundo (uma volta a cada ~70s) */
const ORBIT_SPEED = 0.09;
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const pixelRatio = () => Math.min(window.devicePixelRatio || 1, 2);

/** Gerador determinístico: o desenho não muda a cada resize. */
function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

/** Estrela de 4 pontas côncavas, malha de micropartículas. */
export function AuthParticleStar({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    function draw() {
      const size = canvas!.clientWidth;
      if (size < 2) return;
      const dpr = pixelRatio();
      canvas!.width = Math.round(size * dpr);
      canvas!.height = Math.round(size * dpr);
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);

      const c = size / 2;
      const R = size / 2;
      const a = R * 0.07;
      const b = R * 0.42;
      const star = new Path2D();
      star.moveTo(c, c - R);
      star.bezierCurveTo(c + a, c - b, c + b, c - a, c + R, c);
      star.bezierCurveTo(c + b, c + a, c + a, c + b, c, c + R);
      star.bezierCurveTo(c - a, c + b, c - b, c + a, c - R, c);
      star.bezierCurveTo(c - b, c - a, c - a, c - b, c, c - R);

      // isPointInPath recebe pixels do canvas, por isso o teste usa um canvas sem escala
      const hit = document.createElement("canvas").getContext("2d");
      if (!hit) return;
      const rand = seeded(7);
      const step = Math.max(2.1, size / 120);

      ctx!.fillStyle = "#fff";
      for (let row = 0, y = 0; y <= size; row++, y += step) {
        for (let x = (row % 2) * step * 0.5; x <= size; x += step) {
          if (!hit.isPointInPath(star, x, y)) continue;
          const d = Math.min(1, Math.hypot(x - c, y - c) / R);
          const core = Math.exp(-d * d * 7);
          const tip = Math.max(0, (d - 0.55) / 0.45);
          ctx!.globalAlpha = Math.min(1, (0.38 + core * 0.62 + tip * 0.45) * (0.7 + rand() * 0.45));
          ctx!.beginPath();
          ctx!.arc(x, y, step * (0.31 + core * 0.13 + tip * 0.06), 0, Math.PI * 2);
          ctx!.fill();
        }
      }
    }

    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  return <canvas ref={ref} className={className} aria-hidden />;
}

/**
 * Ícones no anel externo. Sem JS, o CSS (.mf-orbit) faz o giro;
 * com JS, o ângulo vem do relógio, igual em 60, 120 ou 144Hz.
 * Gira em todos os aparelhos, mesmo com "reduzir movimento" ligado (decisão do dono).
 */
export function AuthOrbit() {
  const ringRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ring = ringRef.current;
    if (!ring) return;
    const icons = Array.from(ring.querySelectorAll<HTMLElement>("[data-orbit-icon]"));

    // continua de onde a animação CSS estava, para não dar salto
    const matrix = new DOMMatrixReadOnly(getComputedStyle(ring).transform);
    let angle = Math.atan2(matrix.b, matrix.a);
    let last = performance.now();
    ring.dataset.js = "true";

    const stop = bindVisibilityRaf({
      tick: (now) => {
        const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
        last = now;
        angle = (angle + dt * ORBIT_SPEED) % (Math.PI * 2);
        ring.style.transform = `rotate(${angle}rad)`;
        for (const icon of icons) icon.style.transform = `rotate(${-angle}rad)`;
      },
    });
    return () => {
      stop();
      delete ring.dataset.js;
    };
  }, []);

  return (
    <div ref={ringRef} className="mf-orbit absolute inset-0" aria-hidden>
      {BRANDS.map((key, i) => {
        const angle = ((i + 0.35) / BRANDS.length) * Math.PI * 2;
        return (
          <div
            key={key}
            className="absolute aspect-square w-[9.4%] -translate-x-1/2 -translate-y-1/2"
            style={{
              left: `${(50 + 50 * Math.cos(angle)).toFixed(3)}%`,
              top: `${(50 + 50 * Math.sin(angle)).toFixed(3)}%`,
            }}
          >
            <div
              data-orbit-icon
              className="mf-orbit-icon flex h-full w-full items-center justify-center rounded-full border border-white/20 bg-[#121216] shadow-[0_6px_20px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.1)]"
            >
              <svg width="50%" height="50%" viewBox="0 0 24 24">
                <path fill="#f4f4f5" d={brandPaths[key]} />
              </svg>
            </div>
          </div>
        );
      })}
    </div>
  );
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
