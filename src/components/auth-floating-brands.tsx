"use client";

import { useEffect, useRef } from "react";
import brandPaths from "@/lib/brand-paths.json";
import { bindVisibilityRaf } from "@/lib/raf-visibility";

const BRANDS = [
  { key: "instagram" as const, name: "Instagram" },
  { key: "tiktok" as const, name: "TikTok" },
  { key: "x" as const, name: "X" },
  { key: "telegram" as const, name: "Telegram" },
  { key: "facebook" as const, name: "Facebook" },
  { key: "whatsapp" as const, name: "WhatsApp" },
  { key: "discord" as const, name: "Discord" },
  { key: "google" as const, name: "Google" },
];

type Floater = {
  baseAng: number;
  radius: number;
  size: number;
};

/** z-index da estrela (auth-shell) fica entre BACK_Z e FRONT_Z. */
const BACK_Z = "2";
const FRONT_Z = "6";

/**
 * Logos em anel inclinado em volta da estrela — metade de trás passa por trás dela.
 */
export function AuthFloatingBrands() {
  const rootRef = useRef<HTMLDivElement>(null);
  const itemsRef = useRef<(HTMLDivElement | null)[]>([]);
  const stateRef = useRef<Floater[]>([]);
  const spinRef = useRef(0);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let W = 0;
    let H = 0;
    let cx = 0;
    let cy = 0;
    let last = performance.now();
    let ellipseY = 0.72;

    function layout() {
      const rect = root!.getBoundingClientRect();
      W = rect.width;
      H = rect.height;
      if (W < 2 || H < 2) return;

      const mobile = H < 420 || window.innerWidth < 1024;
      cx = W * 0.5;
      cy = mobile ? H * 0.46 : H * 0.42;

      // no mobile a estrela é ~68vw — órbita precisa ficar FORA dela
      const starHalf = mobile
        ? Math.min(W * 0.34, 140)
        : Math.min(W, H) * 0.35;
      const margin = mobile ? 22 : 36;
      const size = mobile ? 34 : 46;
      const maxR = W * 0.5 - margin - size / 2;
      const R = Math.min(starHalf * (mobile ? 1.3 : 1.2), maxR);

      ellipseY = mobile ? 0.4 : 0.34;

      stateRef.current = BRANDS.map((_, i) => ({
        baseAng: (i / BRANDS.length) * Math.PI * 2,
        radius: R,
        size,
      }));
    }

    function paint(now: number) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!reduce) spinRef.current += dt * 0.22;

      const spin = spinRef.current;

      for (let i = 0; i < stateRef.current.length; i++) {
        const f = stateRef.current[i];
        const el = itemsRef.current[i];
        if (!el) continue;

        const ang = f.baseAng + spin;
        const depth = Math.sin(ang);
        const front = (depth + 1) / 2;
        const x = cx + Math.cos(ang) * f.radius;
        const y = cy + depth * f.radius * ellipseY;
        const scale = 0.72 + 0.28 * front;

        el.style.width = `${f.size}px`;
        el.style.height = `${f.size}px`;
        el.style.transform = `translate3d(${x - f.size / 2}px, ${y - f.size / 2}px, 0) scale(${scale})`;
        el.style.opacity = String(0.3 + 0.6 * front);
        el.style.zIndex = depth < 0 ? BACK_Z : FRONT_Z;
      }
    }

    layout();
    paint(performance.now());
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(layout) : null;
    ro?.observe(root);
    window.addEventListener("resize", layout);

    const stop = reduce
      ? () => undefined
      : bindVisibilityRaf({ tick: paint });

    return () => {
      stop();
      ro?.disconnect();
      window.removeEventListener("resize", layout);
    };
  }, []);

  return (
    <div
      ref={rootRef}
      className="pointer-events-none absolute inset-0 overflow-hidden"
      aria-hidden
    >
      {BRANDS.map((b, i) => {
        const d = brandPaths[b.key];
        return (
          <div
            key={b.key}
            ref={(el) => {
              itemsRef.current[i] = el;
            }}
            className="absolute left-0 top-0 will-change-transform"
            title={b.name}
          >
            <div
              className="flex h-full w-full items-center justify-center rounded-2xl border border-white/25 bg-white/[0.1] shadow-[0_8px_24px_rgba(0,0,0,0.35)] backdrop-blur-md"
              style={{
                boxShadow:
                  "0 8px 24px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.14)",
              }}
            >
              <svg width="55%" height="55%" viewBox="0 0 24 24" aria-hidden>
                <path fill="rgba(255,255,255,0.88)" d={d} />
              </svg>
            </div>
          </div>
        );
      })}
    </div>
  );
}
