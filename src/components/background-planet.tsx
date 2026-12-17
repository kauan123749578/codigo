"use client";

import { useEffect, useRef, useState } from "react";

type LandDot = { lat: number; lon: number; br?: boolean };

const BRAZIL_ID = "076";
const SPIN_KEY = "mf_globe_spin";

function project(lat: number, lon: number, yaw: number, tilt: number) {
  const x = Math.cos(lat) * Math.sin(lon + yaw);
  const y = Math.sin(lat);
  const z = Math.cos(lat) * Math.cos(lon + yaw);
  return {
    x,
    y: y * Math.cos(tilt) - z * Math.sin(tilt),
    z: y * Math.sin(tilt) + z * Math.cos(tilt),
  };
}

function pointInRing(lon: number, lat: number, ring: number[][]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect =
      yi > lat !== yj > lat &&
      lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInPolygon(lon: number, lat: number, rings: number[][][]) {
  if (!rings?.length) return false;
  if (!pointInRing(lon, lat, rings[0])) return false;
  for (let h = 1; h < rings.length; h++) {
    if (pointInRing(lon, lat, rings[h])) return false;
  }
  return true;
}

function sampleLandDots(geo: {
  features: Array<{
    id?: string;
    properties?: { id?: string };
    geometry?: {
      type: string;
      coordinates: number[][][] | number[][][][];
    };
  }>;
}): LandDot[] {
  const dots: LandDot[] = [];
  for (const f of geo.features) {
    const id = String(f.id || f.properties?.id || "");
    const isBr = id === BRAZIL_ID;
    const g = f.geometry;
    if (!g) continue;
    const polys =
      g.type === "Polygon"
        ? [g.coordinates as number[][][]]
        : g.type === "MultiPolygon"
          ? (g.coordinates as number[][][][])
          : [];

    for (const rings of polys) {
      const outer = rings[0];
      if (!outer || outer.length < 3) continue;

      let minLon = Infinity;
      let maxLon = -Infinity;
      let minLat = Infinity;
      let maxLat = -Infinity;
      for (const [lon, lat] of outer) {
        if (lon < minLon) minLon = lon;
        if (lon > maxLon) maxLon = lon;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
      }

      const edgeStep = isBr ? 2 : 4;
      for (let i = 0; i < outer.length - 1; i += edgeStep) {
        dots.push({
          lon: (outer[i][0] * Math.PI) / 180,
          lat: (outer[i][1] * Math.PI) / 180,
          br: isBr,
        });
      }

      const spanLon = Math.max(0.4, maxLon - minLon);
      const spanLat = Math.max(0.4, maxLat - minLat);
      const step = isBr
        ? Math.max(0.35, Math.min(spanLon, spanLat) / 28)
        : Math.max(0.55, Math.min(spanLon, spanLat) / 16);

      for (let lat = minLat; lat <= maxLat; lat += step) {
        for (let lon = minLon; lon <= maxLon; lon += step) {
          const jLon =
            lon +
            ((Math.sin(lat * 12.3 + lon) * 0.5 + 0.5) - 0.5) * step * 0.35;
          const jLat =
            lat +
            ((Math.cos(lon * 9.1 + lat) * 0.5 + 0.5) - 0.5) * step * 0.35;
          if (!pointInPolygon(jLon, jLat, rings)) continue;
          dots.push({
            lon: (jLon * Math.PI) / 180,
            lat: (jLat * Math.PI) / 180,
            br: isBr,
          });
        }
      }
    }
  }
  return dots;
}

let landCache: LandDot[] | null = null;

async function loadLandDots() {
  if (landCache) return landCache;
  const res = await fetch("/world-countries.json");
  const geo = await res.json();
  landCache = sampleLandDots(geo);
  return landCache;
}

type Star = {
  x: number;
  y: number;
  size: number;
  a: number;
  tw: number;
  tws: number;
  rot: number;
  spikes: boolean;
  drift: number;
};

/**
 * Globo pontilhado P&B (estilo Instablack).
 * `interactive` = arrastar + switch Girar (hero).
 */
export function BackgroundPlanet({
  className = "",
  size = 560,
  interactive = false,
}: {
  className?: string;
  size?: number;
  interactive?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [alwaysSpin, setAlwaysSpin] = useState(false);

  useEffect(() => {
    if (!interactive) return;
    try {
      setAlwaysSpin(localStorage.getItem(SPIN_KEY) === "1");
    } catch {
      /* ignore */
    }
  }, [interactive]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrapEl = wrapRef.current;
    if (!canvas || !wrapEl) return;
    const wrap: HTMLDivElement = wrapEl;

    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let raf = 0;
    let alive = true;
    let W = size;
    let H = size;
    let R = size * 0.48;
    let rot = 0.95;
    let tilt = 0.32;
    let last = performance.now();
    let land: LandDot[] = [];

    let dragging = false;
    let hovering = false;
    let lastX = 0;
    let lastY = 0;
    let velYaw = 0;
    const TILT_MIN = -0.45;
    const TILT_MAX = 0.7;

    const stars: Star[] = [];
    const STAR_COUNT = reduce ? 24 : interactive ? 55 : 70;

    function spawnStar(): Star {
      return {
        x: Math.random() * W,
        y: Math.random() * H,
        size: 0.35 + Math.random() * 0.9,
        a: 0.15 + Math.random() * 0.4,
        tw: Math.random() * Math.PI * 2,
        tws: 0.018 + Math.random() * 0.035,
        rot: Math.random() * Math.PI,
        spikes: Math.random() > 0.65,
        drift: 0.06 + Math.random() * 0.14,
      };
    }

    function shouldSpin() {
      if (reduce) return false;
      if (dragging) return false;
      if (interactive) return alwaysSpin || hovering;
      return true;
    }

    function resize() {
      const rect = wrap.getBoundingClientRect();
      const s = Math.max(240, Math.floor(Math.min(rect.width, rect.height, size)));
      W = s;
      H = s;
      canvas!.style.width = `${s}px`;
      canvas!.style.height = `${s}px`;
      canvas!.width = Math.floor(s * dpr);
      canvas!.height = Math.floor(s * dpr);
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      R = s * 0.48;
      if (!stars.length) {
        for (let i = 0; i < STAR_COUNT; i++) stars.push(spawnStar());
      }
    }

    function drawStar(
      x: number,
      y: number,
      sz: number,
      rotA: number,
      alpha: number,
      spikes: boolean
    ) {
      ctx!.save();
      ctx!.translate(x, y);
      ctx!.rotate(rotA);
      ctx!.globalAlpha = alpha;
      if (spikes) {
        ctx!.beginPath();
        for (let i = 0; i < 8; i++) {
          const ang = (i * Math.PI) / 4;
          const r = i % 2 === 0 ? sz : sz * 0.28;
          const px = Math.cos(ang) * r;
          const py = Math.sin(ang) * r;
          if (i === 0) ctx!.moveTo(px, py);
          else ctx!.lineTo(px, py);
        }
        ctx!.closePath();
        ctx!.fillStyle = "#fff";
        ctx!.fill();
      } else {
        const g = ctx!.createRadialGradient(0, 0, 0, 0, 0, sz * 2.2);
        g.addColorStop(0, "rgba(255,255,255,1)");
        g.addColorStop(0.35, "rgba(255,255,255,0.5)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx!.beginPath();
        ctx!.fillStyle = g;
        ctx!.arc(0, 0, sz * 2.2, 0, Math.PI * 2);
        ctx!.fill();
        ctx!.beginPath();
        ctx!.fillStyle = "#fff";
        ctx!.arc(0, 0, Math.max(0.4, sz * 0.35), 0, Math.PI * 2);
        ctx!.fill();
      }
      ctx!.restore();
    }

    function draw(now: number) {
      if (!alive) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      if (!dragging && !reduce) {
        if (shouldSpin()) {
          rot += dt * (interactive ? 0.085 : 0.07);
        } else if (Math.abs(velYaw) > 0.00015) {
          rot += velYaw * dt;
          velYaw *= Math.pow(0.05, dt);
          if (Math.abs(velYaw) < 0.00015) velYaw = 0;
        }
      }

      const cx = W * 0.5;
      const cy = H * 0.52;
      ctx!.clearRect(0, 0, W, H);

      for (const s of stars) {
        s.tw += s.tws;
        s.rot += s.tws * 0.12;
        s.x += Math.sin(s.tw) * s.drift;
        s.y += Math.cos(s.tw * 0.85) * s.drift * 0.7;
        if (s.x < -6) s.x = W + 6;
        if (s.x > W + 6) s.x = -6;
        if (s.y < -6) s.y = H + 6;
        if (s.y > H + 6) s.y = -6;
        const twinkle = 0.45 + 0.55 * Math.abs(Math.sin(s.tw));
        const dx = s.x - cx;
        const dy = s.y - cy;
        if (dx * dx + dy * dy > (R + 8) * (R + 8)) {
          drawStar(
            s.x,
            s.y,
            s.size * (0.75 + twinkle * 0.35),
            s.rot,
            s.a * twinkle * 0.7,
            s.spikes
          );
        }
      }

      ctx!.beginPath();
      ctx!.arc(cx, cy, R, 0, Math.PI * 2);
      const ball = ctx!.createRadialGradient(
        cx - R * 0.32,
        cy - R * 0.38,
        R * 0.08,
        cx,
        cy,
        R
      );
      ball.addColorStop(0, "#18181b");
      ball.addColorStop(0.55, "#0a0a0c");
      ball.addColorStop(1, "#050506");
      ctx!.fillStyle = ball;
      ctx!.fill();

      ctx!.save();
      ctx!.beginPath();
      ctx!.arc(cx, cy, R - 0.5, 0, Math.PI * 2);
      ctx!.clip();

      ctx!.strokeStyle = "rgba(255,255,255,0.035)";
      ctx!.lineWidth = 1;
      for (let i = -3; i <= 3; i++) {
        const lat = (i * 18 * Math.PI) / 180;
        ctx!.beginPath();
        let started = false;
        for (let j = 0; j <= 64; j++) {
          const lon = (j / 64) * Math.PI * 2 - Math.PI;
          const pr = project(lat, lon, rot, tilt);
          if (pr.z < 0.18) {
            started = false;
            continue;
          }
          const px = cx + pr.x * R;
          const py = cy - pr.y * R;
          if (!started) {
            ctx!.moveTo(px, py);
            started = true;
          } else ctx!.lineTo(px, py);
        }
        ctx!.stroke();
      }
      for (let i = 0; i < 12; i++) {
        const lon0 = (i / 12) * Math.PI * 2;
        ctx!.beginPath();
        let started = false;
        for (let j = 0; j <= 48; j++) {
          const lat = ((j / 48) * 160 - 80) * (Math.PI / 180);
          const pr = project(lat, lon0, rot, tilt);
          if (pr.z < 0.18) {
            started = false;
            continue;
          }
          const px = cx + pr.x * R;
          const py = cy - pr.y * R;
          if (!started) {
            ctx!.moveTo(px, py);
            started = true;
          } else ctx!.lineTo(px, py);
        }
        ctx!.stroke();
      }

      for (const d of land) {
        const pr = project(d.lat, d.lon, rot, tilt);
        if (pr.z < 0.14) continue;
        const radial = Math.sqrt(pr.x * pr.x + pr.y * pr.y);
        if (radial > 0.97) continue;
        const limb = Math.max(0, Math.min(1, (0.97 - radial) / 0.16));
        const depth = Math.min(1, pr.z);
        const fade = depth * limb;
        if (fade < 0.08) continue;
        const px = cx + pr.x * R;
        const py = cy - pr.y * R;
        const dotSize = d.br ? 1.0 + depth * 0.4 : 0.55 + depth * 0.22;
        const a = (d.br ? 0.28 + depth * 0.5 : 0.05 + depth * 0.18) * limb;
        ctx!.beginPath();
        ctx!.fillStyle = d.br
          ? `rgba(255,255,255,${a.toFixed(3)})`
          : `rgba(150,150,155,${a.toFixed(3)})`;
        ctx!.arc(px, py, dotSize, 0, Math.PI * 2);
        ctx!.fill();
      }

      const pin = project((-15.8 * Math.PI) / 180, (-47.9 * Math.PI) / 180, rot, tilt);
      if (pin.z > 0.18) {
        const px = cx + pin.x * R;
        const py = cy - pin.y * R;
        const glow = ctx!.createRadialGradient(px, py, 0, px, py, 10);
        glow.addColorStop(0, "rgba(255,255,255,0.28)");
        glow.addColorStop(0.45, "rgba(255,255,255,0.06)");
        glow.addColorStop(1, "rgba(255,255,255,0)");
        ctx!.beginPath();
        ctx!.fillStyle = glow;
        ctx!.arc(px, py, 10, 0, Math.PI * 2);
        ctx!.fill();
        ctx!.beginPath();
        ctx!.fillStyle = "#fff";
        ctx!.arc(px, py, 2.2, 0, Math.PI * 2);
        ctx!.fill();
      }

      const shine = ctx!.createRadialGradient(
        cx - R * 0.4,
        cy - R * 0.42,
        0,
        cx - R * 0.05,
        cy - R * 0.05,
        R * 0.9
      );
      shine.addColorStop(0, "rgba(255,255,255,0.08)");
      shine.addColorStop(0.35, "rgba(255,255,255,0.02)");
      shine.addColorStop(1, "rgba(0,0,0,0)");
      ctx!.beginPath();
      ctx!.arc(cx, cy, R, 0, Math.PI * 2);
      ctx!.fillStyle = shine;
      ctx!.fill();

      const rim = ctx!.createRadialGradient(cx, cy, R * 0.72, cx, cy, R);
      rim.addColorStop(0, "rgba(5,5,6,0)");
      rim.addColorStop(0.7, "rgba(5,5,6,0)");
      rim.addColorStop(1, "rgba(5,5,6,0.55)");
      ctx!.beginPath();
      ctx!.arc(cx, cy, R, 0, Math.PI * 2);
      ctx!.fillStyle = rim;
      ctx!.fill();

      const shade = ctx!.createLinearGradient(cx - R * 0.2, cy, cx + R, cy);
      shade.addColorStop(0, "rgba(0,0,0,0)");
      shade.addColorStop(0.55, "rgba(0,0,0,0)");
      shade.addColorStop(1, "rgba(0,0,0,0.22)");
      ctx!.beginPath();
      ctx!.arc(cx, cy, R, 0, Math.PI * 2);
      ctx!.fillStyle = shade;
      ctx!.fill();
      ctx!.restore();

      ctx!.beginPath();
      ctx!.arc(cx, cy, R - 0.5, 0, Math.PI * 2);
      ctx!.strokeStyle = "rgba(255,255,255,0.22)";
      ctx!.lineWidth = 0.85;
      ctx!.stroke();

      raf = requestAnimationFrame(draw);
    }

    function onDown(e: PointerEvent) {
      if (!interactive) return;
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      velYaw = 0;
      wrap.classList.add("cursor-grabbing");
      wrap.setPointerCapture?.(e.pointerId);
      e.preventDefault();
    }
    function onMove(e: PointerEvent) {
      if (!interactive || !dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      rot += dx * 0.0055;
      tilt = Math.max(TILT_MIN, Math.min(TILT_MAX, tilt + dy * 0.0035));
      velYaw = dx * 0.09;
      e.preventDefault();
    }
    function onUp(e: PointerEvent) {
      if (!interactive) return;
      dragging = false;
      wrap.classList.remove("cursor-grabbing");
      try {
        wrap.releasePointerCapture?.(e.pointerId);
      } catch {
        /* ignore */
      }
    }
    function onEnter() {
      hovering = true;
    }
    function onLeave() {
      hovering = false;
    }

    let onResize: (() => void) | null = null;

    loadLandDots()
      .then((dots) => {
        if (!alive) return;
        land = dots;
        onResize = resize;
        resize();
        window.addEventListener("resize", onResize);
        if (interactive) {
          wrap.addEventListener("pointerdown", onDown);
          window.addEventListener("pointermove", onMove);
          window.addEventListener("pointerup", onUp);
          wrap.addEventListener("pointerenter", onEnter);
          wrap.addEventListener("pointerleave", onLeave);
        }
        raf = requestAnimationFrame(draw);
      })
      .catch(() => {
        if (!alive) return;
        onResize = resize;
        resize();
        window.addEventListener("resize", onResize);
        raf = requestAnimationFrame(draw);
      });

    return () => {
      alive = false;
      if (raf) cancelAnimationFrame(raf);
      if (onResize) window.removeEventListener("resize", onResize);
      if (interactive) {
        wrap.removeEventListener("pointerdown", onDown);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        wrap.removeEventListener("pointerenter", onEnter);
        wrap.removeEventListener("pointerleave", onLeave);
      }
    };
  }, [size, interactive, alwaysSpin]);

  function toggleSpin() {
    setAlwaysSpin((v) => {
      const next = !v;
      try {
        localStorage.setItem(SPIN_KEY, next ? "1" : "0");
      } catch {
        /* ignore */
      }
      return next;
    });
  }

  return (
    <div className={`relative aspect-square w-full max-w-full ${className}`}>
      {interactive && (
        <button
          type="button"
          onClick={toggleSpin}
          className="absolute left-2 top-2 z-20 inline-flex items-center gap-2 rounded-full border border-white/12 bg-black/55 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-300 backdrop-blur-md transition hover:border-white/25 hover:text-white"
          title="Girar o planeta o tempo todo"
        >
          <span
            className={`relative h-4 w-7 rounded-full transition ${
              alwaysSpin ? "bg-white" : "bg-white/20"
            }`}
          >
            <span
              className={`absolute top-0.5 h-3 w-3 rounded-full transition ${
                alwaysSpin
                  ? "left-3.5 bg-black"
                  : "left-0.5 bg-zinc-400"
              }`}
            />
          </span>
          Girar
        </button>
      )}
      <div
        ref={wrapRef}
        className={`relative h-full w-full ${
          interactive ? "cursor-grab touch-none select-none" : "pointer-events-none"
        }`}
        title={interactive ? "Arraste · hover gira · switch = sempre girando" : undefined}
        aria-hidden={!interactive}
      >
        <div className="pointer-events-none absolute left-1/2 top-1/2 h-[70%] w-[70%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/[0.04] blur-[60px]" />
        <canvas ref={canvasRef} className="relative z-[1] block h-full w-full" />
      </div>
    </div>
  );
}
