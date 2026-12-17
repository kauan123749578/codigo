"use client";

import { useEffect, useRef } from "react";
import { bindVisibilityRaf } from "@/lib/raf-visibility";

type Star = {
  x: number;
  y: number;
  r: number;
  a: number;
  tw: number;
  tws: number;
  spike: boolean;
};

/** Campo de estrelas animado — fundo do painel */
export function Starfield({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    let W = 0;
    let H = 0;
    const stars: Star[] = [];

    function spawn(): Star {
      return {
        x: Math.random() * W,
        y: Math.random() * H,
        r: 0.3 + Math.random() * 1.05,
        a: 0.12 + Math.random() * 0.5,
        tw: Math.random() * Math.PI * 2,
        tws: 0.012 + Math.random() * 0.028,
        spike: Math.random() > 0.82,
      };
    }

    function resize() {
      const parent = canvas!.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      W = Math.max(1, Math.floor(rect.width));
      H = Math.max(1, Math.floor(rect.height));
      canvas!.width = Math.floor(W * dpr);
      canvas!.height = Math.floor(H * dpr);
      canvas!.style.width = `${W}px`;
      canvas!.style.height = `${H}px`;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);

      const area = W * H;
      const mobile = W < 768;
      const target = reduce
        ? 28
        : Math.min(mobile ? 70 : 110, Math.floor(area / (mobile ? 14000 : 11000)));
      while (stars.length < target) stars.push(spawn());
      while (stars.length > target) stars.pop();
    }

    function drawStar(s: Star, alpha: number) {
      ctx!.globalAlpha = alpha;
      if (s.spike) {
        ctx!.save();
        ctx!.translate(s.x, s.y);
        ctx!.rotate(s.tw * 0.15);
        ctx!.beginPath();
        for (let i = 0; i < 8; i++) {
          const ang = (i * Math.PI) / 4;
          const rr = i % 2 === 0 ? s.r * 1.8 : s.r * 0.45;
          const px = Math.cos(ang) * rr;
          const py = Math.sin(ang) * rr;
          if (i === 0) ctx!.moveTo(px, py);
          else ctx!.lineTo(px, py);
        }
        ctx!.closePath();
        ctx!.fillStyle = "#fff";
        ctx!.fill();
        ctx!.restore();
      } else {
        // círculo simples — sem createRadialGradient por estrela/frame
        ctx!.beginPath();
        ctx!.fillStyle = "#fff";
        ctx!.arc(s.x, s.y, Math.max(0.4, s.r * 0.55), 0, Math.PI * 2);
        ctx!.fill();
      }
    }

    function paint() {
      ctx!.clearRect(0, 0, W, H);
      ctx!.globalAlpha = 1;
      for (const s of stars) {
        const twinkle = 0.4 + 0.6 * Math.abs(Math.sin(s.tw));
        drawStar(s, s.a * twinkle);
      }
      ctx!.globalAlpha = 1;
    }

    resize();

    if (reduce) {
      paint();
      const onResize = () => {
        resize();
        paint();
      };
      window.addEventListener("resize", onResize);
      return () => window.removeEventListener("resize", onResize);
    }

    const onResize = () => resize();
    window.addEventListener("resize", onResize);

    const stop = bindVisibilityRaf({
      tick: () => {
        for (const s of stars) {
          s.tw += s.tws;
          s.x += Math.sin(s.tw) * 0.03;
          s.y += Math.cos(s.tw * 0.7) * 0.02;
          if (s.x < -4) s.x = W + 4;
          if (s.x > W + 4) s.x = -4;
          if (s.y < -4) s.y = H + 4;
          if (s.y > H + 4) s.y = -4;
        }
        paint();
      },
    });

    return () => {
      stop();
      window.removeEventListener("resize", onResize);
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
