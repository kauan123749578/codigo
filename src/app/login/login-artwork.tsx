"use client";

import { useEffect, useRef } from "react";
import brandPaths from "@/lib/brand-paths.json";
import { createStar, CX, CY, RINGS } from "./login-star";

const ORBIT_SECONDS = 48;

/* sentido horário a partir da base */
const brands = (["x", "telegram", "facebook", "whatsapp", "google", "instagram", "tiktok"] as const).map(
  (name, index, all) => {
    const angle = Math.PI / 2 + (index / all.length) * Math.PI * 2;
    return {
      name,
      x: (CX + RINGS[1] * Math.cos(angle)).toFixed(2),
      y: (CY + RINGS[1] * Math.sin(angle)).toFixed(2),
    };
  },
);

/* Faixas curvas: a luz acompanha a borda e some para dentro, sem camada cinza por cima do preto. */
const bands = [
  { id: "top", edge: "M392 0C500 28 545 130 704 176", close: "V0Z", glow: 0.14 },
  { id: "top-back", edge: "M548 0C610 40 640 95 704 128", close: "V0Z", glow: 0.07 },
  { id: "bottom", edge: "M385 660C520 625 580 540 704 500", close: "V660Z", glow: 0.14 },
  { id: "bottom-back", edge: "M480 660C570 640 630 600 704 588", close: "V660Z", glow: 0.07 },
];

export function LoginArtwork() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wavesRef = useRef<SVGSVGElement>(null);
  const orbitRef = useRef<SVGGElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const waves = wavesRef.current;
    const orbit = orbitRef.current;
    if (!canvas || !waves || !orbit) return;
    const star = createStar(canvas);
    const icons = Array.from(orbit.querySelectorAll<SVGGElement>("[data-icon]"));
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

    let frame = 0;
    let last = 0;
    let time = 0;
    let angle = 0;
    let speed = 1;
    let hovering = false;
    let visible = false;

    const tick = (now: number) => {
      const delta = last ? Math.min((now - last) / 1000, 0.05) : 0;
      last = now;
      time += delta;
      /* desacelera e retoma suavemente no hover */
      speed += ((hovering ? 0 : 1) - speed) * Math.min(1, delta * 7);
      angle = (angle + (delta * speed * 360) / ORBIT_SECONDS) % 360;
      orbit.setAttribute("transform", `rotate(${angle.toFixed(3)} ${CX} ${CY})`);
      /* contra-rotação: o logo orbita sem virar de cabeça para baixo */
      for (const icon of icons) icon.setAttribute("transform", `rotate(${(-angle).toFixed(3)})`);
      star?.draw(time);
      frame = requestAnimationFrame(tick);
    };

    const sync = () => {
      cancelAnimationFrame(frame);
      last = 0;
      if (!visible) return;
      if (reduced.matches) star?.draw(time);
      else frame = requestAnimationFrame(tick);
    };

    /* no celular a arte fica com display: none, então a animação nem roda */
    const observer = new ResizeObserver(() => {
      visible = canvas.clientWidth > 0;
      if (visible) star?.resize(waves.getBoundingClientRect().width);
      sync();
    });
    const enter = () => { hovering = true; };
    const leave = () => { hovering = false; };

    observer.observe(canvas);
    reduced.addEventListener("change", sync);
    orbit.addEventListener("pointerenter", enter);
    orbit.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      reduced.removeEventListener("change", sync);
      orbit.removeEventListener("pointerenter", enter);
      orbit.removeEventListener("pointerleave", leave);
    };
  }, []);

  return (
    <div className="zl-artwork" aria-hidden="true">
      <svg ref={wavesRef} className="zl-waves" viewBox="0 0 704 660" preserveAspectRatio="none">
        <defs>
          <linearGradient id="zl-edge">
            <stop stopColor="#fff" stopOpacity="0" />
            <stop offset=".6" stopColor="#fff" stopOpacity=".45" />
            <stop offset="1" stopColor="#fff" stopOpacity=".14" />
          </linearGradient>
          <linearGradient id="zl-edge-left">
            <stop stopColor="#fff" stopOpacity="0" />
            <stop offset=".5" stopColor="#fff" stopOpacity=".5" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <filter id="zl-soft" x="-20%" y="-40%" width="140%" height="180%">
            <feGaussianBlur stdDeviation="13" />
          </filter>
          {bands.map(({ id, edge, close }) => (
            <clipPath key={id} id={`zl-band-${id}`}>
              <path d={edge + close} />
            </clipPath>
          ))}
        </defs>
        {bands.map(({ id, edge, glow }) => (
          <g key={id} fill="none">
            <g clipPath={`url(#zl-band-${id})`}>
              <path d={edge} stroke="#fff" strokeOpacity={glow} strokeWidth="46" filter="url(#zl-soft)" />
            </g>
            <path d={edge} stroke="url(#zl-edge)" strokeOpacity={glow * 6} vectorEffect="non-scaling-stroke" />
          </g>
        ))}
        <path
          d="M0 345C74.7 390 112 455 165.3 515"
          fill="none"
          stroke="url(#zl-edge-left)"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <canvas ref={canvasRef} className="zl-canvas" />
      <svg className="zl-orbits" viewBox="0 0 660 660">
        <g fill="none" stroke="#fff" strokeOpacity=".12">
          {RINGS.map((radius) => (
            <circle key={radius} cx={CX} cy={CY} r={radius} vectorEffect="non-scaling-stroke" />
          ))}
        </g>
        <g ref={orbitRef} className="zl-orbit">
          {/* faixa invisível: pausa também entre um logo e outro */}
          <circle cx={CX} cy={CY} r={RINGS[1]} fill="none" stroke="transparent" strokeWidth="46" />
          {brands.map(({ name, x, y }) => (
            <g key={name} transform={`translate(${x} ${y})`}>
              <g data-icon="">
                <circle r="22" fill="#0a0a0d" stroke="#fff" strokeOpacity=".2" />
                <path transform="translate(-10 -10) scale(.8333)" d={brandPaths[name]} fill="#fff" />
              </g>
            </g>
          ))}
        </g>
      </svg>
    </div>
  );
}

export function LoginSurface() {
  return (
    <div className="zl-surface" aria-hidden="true">
      <svg className="zl-curve" viewBox="0 0 43 660" preserveAspectRatio="none">
        <path d="M42 0C16 20 0 48 0 95V612C0 636 -7 650 -22 660H43V0Z" fill="#fff" />
      </svg>
      <svg className="zl-paper" viewBox="0 0 477 660" preserveAspectRatio="none">
        <defs>
          <linearGradient id="zl-paper-wave" x1="1" y1="0" x2=".3" y2="1">
            <stop stopColor="#eceef2" />
            <stop offset="1" stopColor="#f3f4f6" stopOpacity=".35" />
          </linearGradient>
        </defs>
        <path d="M300 0C330 95 410 150 477 160V0Z" fill="#f3f4f6" />
        <path d="M365 0C385 62 430 98 477 108V0Z" fill="#eceef2" />
        <path d="M30 660C130 560 300 610 477 470V660Z" fill="url(#zl-paper-wave)" />
        <path d="M110 660C230 590 370 620 477 525V660Z" fill="#f3f4f6" />
        <path d="M270 660C350 625 420 630 477 585V660Z" fill="#eceef2" />
      </svg>
    </div>
  );
}
