"use client";

import { useEffect, useState } from "react";
import { ServiceIcon } from "@/lib/service-icons";
import { GmailLogo } from "./gmail-logo";

const brands = [
  { code: "ig", name: "Instagram", glow: "rgba(225,48,108,0.55)" },
  { code: "tt", name: "TikTok", glow: "rgba(37,244,238,0.45)" },
  { code: "tw", name: "X", glow: "rgba(255,255,255,0.35)" },
  { code: "tg", name: "Telegram", glow: "rgba(34,158,217,0.5)" },
];

type FlowStep = 0 | 1 | 2 | 3 | 4;

const STEPS: Array<{
  id: FlowStep;
  ms: number;
  status: string;
  statusTone: "amber" | "sky" | "fuchsia" | "emerald";
  gmailLabel: string;
  gmailSub: string;
  order: { title: string; sub: string; icon: string; state: "idle" | "loading" | "done" };
  code: { title: string; sub: string; icon: string; state: "idle" | "loading" | "done"; otp?: string };
}> = [
  {
    id: 0,
    ms: 2000,
    status: "Comprando Gmail · Instagram",
    statusTone: "amber",
    gmailLabel: "Reservando Gmail",
    gmailSub: "debitando R$ 0,31…",
    order: { title: "Compra Instagram", sub: "pagando pedido", icon: "…", state: "loading" },
    code: { title: "OTP Instagram", sub: "aguardando compra", icon: "○", state: "idle" },
  },
  {
    id: 1,
    ms: 2100,
    status: "Gmail comprado",
    statusTone: "sky",
    gmailLabel: "Gmail do Instagram",
    gmailSub: "ig****@gmail.com",
    order: { title: "Gmail liberado", sub: "caixa Instagram", icon: "↗", state: "done" },
    code: { title: "Aguardando código", sub: "inbox Instagram…", icon: "…", state: "loading" },
  },
  {
    id: 2,
    ms: 2200,
    status: "Instagram pediu o código",
    statusTone: "fuchsia",
    gmailLabel: "Gmail do Instagram",
    gmailSub: "lendo inbox…",
    order: { title: "Pedido ativo", sub: "Instagram · Gmail", icon: "↗", state: "done" },
    code: { title: "OTP a caminho", sub: "detectando e-mail", icon: "↓", state: "loading" },
  },
  {
    id: 3,
    ms: 2800,
    status: "OTP Instagram recebido",
    statusTone: "emerald",
    gmailLabel: "Gmail do Instagram",
    gmailSub: "código entregue",
    order: { title: "Compra concluída", sub: "R$ 0,31 · Gmail", icon: "✓", state: "done" },
    code: { title: "Código Instagram", sub: "OTP no inbox", icon: "✓", state: "done", otp: "482917" },
  },
  {
    id: 4,
    ms: 1300,
    status: "Pronto pra nova compra…",
    statusTone: "emerald",
    gmailLabel: "Gmail do Instagram",
    gmailSub: "ciclo completo",
    order: { title: "Compra concluída", sub: "R$ 0,31 · Gmail", icon: "✓", state: "done" },
    code: { title: "Código Instagram", sub: "ciclo completo", icon: "✓", state: "done", otp: "482917" },
  },
];

const STATUS_PILL: Record<(typeof STEPS)[number]["statusTone"], string> = {
  amber: "border-amber-400/30 bg-amber-500/10 text-amber-200 shadow-[0_0_20px_rgba(251,191,36,0.18)]",
  sky: "border-white/20 bg-white/10 text-zinc-200 shadow-[0_0_20px_rgba(255,255,255,0.1)]",
  fuchsia: "border-white/20 bg-white/10 text-zinc-200 shadow-[0_0_20px_rgba(255,255,255,0.1)]",
  emerald: "border-emerald-400/25 bg-emerald-500/10 text-emerald-300 shadow-[0_0_20px_rgba(52,211,153,0.15)]",
};

/** Card hero: compra Gmail Instagram → feixes → badges */
export function ConnectedFlowCard() {
  const [step, setStep] = useState<FlowStep>(0);

  useEffect(() => {
    const current = STEPS[step];
    const t = setTimeout(() => {
      setStep(((step + 1) % STEPS.length) as FlowStep);
    }, current.ms);
    return () => clearTimeout(t);
  }, [step]);

  const scene = STEPS[step];

  return (
    <div className="mf-glass mf-glass-lit relative flex min-h-0 flex-col justify-between overflow-hidden p-5 sm:p-6 md:p-7 lg:col-span-7">
      <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-white/[0.06] blur-[90px]" />
      <div className="pointer-events-none absolute -bottom-24 left-10 hidden h-56 w-56 rounded-full bg-white/[0.04] blur-[80px] sm:block" />
      <div
        className="pointer-events-none absolute inset-0 opacity-25 sm:opacity-30"
        style={{
          backgroundImage:
            "radial-gradient(rgba(255,255,255,0.11) 1px, transparent 1px)",
          backgroundSize: "18px 18px",
          maskImage:
            "radial-gradient(ellipse 80% 70% at 70% 40%, black, transparent)",
        }}
      />

      <div className="relative z-10 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div
            className={`mb-2 inline-flex max-w-full items-center gap-2 rounded-full border px-2.5 py-1 text-[11px] font-medium ${STATUS_PILL[scene.statusTone]}`}
          >
            <span className="relative flex h-1.5 w-1.5 shrink-0">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-current opacity-50" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-current" />
            </span>
            <span key={scene.status} className="mf-status-swap truncate">
              {scene.status}
            </span>
          </div>
          <h3
            className="text-xl font-bold tracking-tight text-white sm:text-2xl md:text-[1.65rem]"
            style={{ fontFamily: "var(--font-syne), sans-serif" }}
          >
            Um endereço.{" "}
            <span className="bg-gradient-to-r from-white via-zinc-300 to-zinc-500 bg-clip-text text-transparent">
              Tudo conectado.
            </span>
          </h3>
          <p className="mt-1.5 max-w-md text-sm text-zinc-400">
            Demo ao vivo: comprando Gmail pro Instagram — e-mail na hora, OTP no
            inbox.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {brands.map((b) => {
            const hot = b.code === "ig";
            return (
              <span
                key={b.code}
                title={b.name}
                className={`inline-flex transition-all duration-500 ${
                  hot ? "scale-110 mf-ig-pulse" : "scale-100 opacity-55"
                }`}
                style={{
                  filter: hot ? `drop-shadow(0 0 12px ${b.glow})` : undefined,
                }}
              >
                <ServiceIcon
                  code={b.code}
                  name={b.name}
                  size={16}
                  className={`h-8 w-8 rounded-xl ring-1 ${
                    hot ? "ring-pink-400/60" : "ring-white/15"
                  }`}
                />
              </span>
            );
          })}
        </div>
      </div>

      <div className="relative z-10 mt-5 sm:mt-6">
        <ConnectedFlowDiagram step={step} scene={scene} />
      </div>

      <div className="relative z-10 mt-4 flex items-center gap-1.5 sm:mt-5">
        {STEPS.slice(0, 4).map((s) => (
          <span
            key={s.id}
            className={`h-1 rounded-full transition-all duration-500 ${
              step === s.id
                ? "w-6 bg-gradient-to-r from-zinc-500 via-zinc-300 to-white"
                : step > s.id
                  ? "w-3 bg-white/35"
                  : "w-2 bg-white/15"
            }`}
          />
        ))}
      </div>
    </div>
  );
}

function ConnectedFlowDiagram({
  step,
  scene,
}: {
  step: FlowStep;
  scene: (typeof STEPS)[number];
}) {
  const buying = step === 0;
  const bought = step >= 1;
  const codeHot = step >= 2;

  return (
    <div className="relative mx-auto flex w-full max-w-2xl flex-col items-center gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-1">
      {/* Instagram → Gmail purchase node */}
      <div
        className={`mf-float relative flex w-full max-w-[13.5rem] shrink-0 flex-col items-center rounded-2xl border bg-white/[0.07] p-3.5 text-center shadow-[0_16px_40px_rgba(0,0,0,0.45)] backdrop-blur-xl transition-all duration-500 sm:w-[12.5rem] sm:p-4 ${
          buying
            ? "border-pink-400/50 shadow-[0_0_40px_rgba(225,48,108,0.35)]"
            : bought
              ? "border-emerald-400/35 shadow-[0_0_36px_rgba(52,211,153,0.2)]"
              : "border-white/15"
        }`}
      >
        <div className="pointer-events-none absolute -inset-px rounded-2xl bg-gradient-to-b from-white/25 via-transparent to-transparent opacity-60" />
        <div className="pointer-events-none absolute top-4 left-1/2 h-14 w-20 -translate-x-1/2 rounded-full bg-pink-500/25 blur-xl mf-aura" />

        {/* Stack: Instagram compra Gmail */}
        <div className="relative mb-2.5 flex items-center justify-center gap-1.5 sm:mb-3">
          <div
            className={`relative z-10 transition-all duration-700 ${
              buying ? "mf-buy-ig translate-x-1 scale-105" : "translate-x-0"
            }`}
          >
            <ServiceIcon code="ig" name="Instagram" size={18} className="h-11 w-11 rounded-2xl ring-2 ring-pink-400/40" />
            {buying && (
              <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-pink-500 px-1.5 py-[1px] text-[8px] font-bold text-white shadow-[0_0_12px_rgba(225,48,108,0.8)]">
                comprando
              </span>
            )}
          </div>

          <span
            className={`relative z-[5] text-sm font-bold transition-all duration-500 ${
              buying ? "text-pink-300 mf-buy-arrow" : bought ? "text-emerald-300" : "text-zinc-500"
            }`}
          >
            {bought ? "→" : "⇢"}
          </span>

          <div
            className={`relative z-10 flex h-11 w-11 items-center justify-center rounded-2xl border bg-[#0d0d0f]/95 shadow-[0_8px_24px_rgba(0,0,0,0.4)] transition-all duration-500 ${
              buying
                ? "border-amber-400/50 mf-buy-gmail"
                : bought
                  ? "border-emerald-400/40"
                  : "border-white/20"
            }`}
          >
            <GmailLogo className="h-7 w-7" />
            {buying && (
              <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-amber-400 text-[9px] font-bold text-black shadow-[0_0_12px_rgba(251,191,36,0.8)]">
                …
              </span>
            )}
            {step >= 3 && (
              <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-400 text-[9px] font-bold text-black shadow-[0_0_12px_rgba(52,211,153,0.8)]">
                ✓
              </span>
            )}
          </div>
        </div>

        <span key={scene.gmailLabel} className="mf-status-swap relative text-xs font-bold text-white">
          {scene.gmailLabel}
        </span>
        <span
          key={scene.gmailSub}
          className={`mf-status-swap relative mt-0.5 text-[11px] ${
            bought && step < 3 ? "font-mono text-zinc-300" : "text-zinc-400"
          }`}
        >
          {scene.gmailSub}
        </span>

        {buying && (
          <span className="mf-price-pop relative mt-2 inline-flex items-center rounded-full border border-pink-400/35 bg-pink-500/15 px-2 py-0.5 text-[10px] font-semibold text-pink-200">
            − R$ 0,31
          </span>
        )}
        {step === 1 && (
          <span className="mf-price-pop relative mt-2 inline-flex items-center rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
            pago · Gmail ativo
          </span>
        )}
      </div>

      {/* Conector vertical (mobile) */}
      <div className="flex h-16 w-full max-w-[13.5rem] items-center justify-center sm:hidden">
        <svg className="h-16 w-10 overflow-visible" viewBox="0 0 40 70" fill="none">
          <defs>
            <linearGradient id="beamMobile" x1="20" y1="0" x2="20" y2="70" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.3" />
              <stop offset="50%" stopColor="#E8E8E8" stopOpacity="1" />
              <stop offset="100%" stopColor="#A3A3A3" stopOpacity="0.35" />
            </linearGradient>
          </defs>
          <path d="M20 2 V68" stroke="rgba(255,255,255,0.1)" strokeWidth="2" />
          <path
            d="M20 2 V68"
            stroke="url(#beamMobile)"
            strokeWidth="2.5"
            strokeLinecap="round"
            className={bought || codeHot ? "mf-animate-beam-fast" : "opacity-40"}
          />
          <circle cx="20" cy="20" r="3" fill="#F0F0F0" className="mf-node-pulse" />
          <circle cx="20" cy="50" r="3" fill="#D4D4D4" className="mf-node-pulse-delay" />
        </svg>
      </div>

      {/* Conector horizontal (desktop) */}
      <div className="relative hidden h-36 min-w-[110px] max-w-[220px] flex-1 items-center justify-center sm:flex">
        <svg
          className="h-full w-full overflow-visible"
          viewBox="0 0 220 140"
          fill="none"
          preserveAspectRatio="xMidYMid meet"
        >
          <defs>
            <linearGradient id="rail" x1="0" y1="70" x2="220" y2="70" gradientUnits="userSpaceOnUse">
              <stop stopColor="rgba(255,255,255,0.04)" />
              <stop offset="1" stopColor="rgba(255,255,255,0.12)" />
            </linearGradient>
            <linearGradient id="beamPink" x1="0" y1="70" x2="220" y2="28" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
              <stop offset="35%" stopColor="#F0F0F0" stopOpacity="1" />
              <stop offset="100%" stopColor="#A3A3A3" stopOpacity="0.35" />
            </linearGradient>
            <linearGradient id="beamPurple" x1="0" y1="70" x2="220" y2="112" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
              <stop offset="35%" stopColor="#D4D4D4" stopOpacity="1" />
              <stop offset="100%" stopColor="#8A8A8A" stopOpacity="0.25" />
            </linearGradient>
            <filter id="glowSoft" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="2.2" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          <path d="M 4 70 C 90 70, 110 28, 216 28" stroke="url(#rail)" strokeWidth="2" />
          <path d="M 4 70 C 90 70, 110 112, 216 112" stroke="url(#rail)" strokeWidth="2" />

          <path
            d="M 4 70 C 90 70, 110 28, 216 28"
            stroke="url(#beamPink)"
            strokeWidth="3"
            strokeLinecap="round"
            filter="url(#glowSoft)"
            className={bought ? "mf-animate-beam" : "opacity-30"}
          />
          <path
            d="M 4 70 C 90 70, 110 112, 216 112"
            stroke="url(#beamPurple)"
            strokeWidth="3"
            strokeLinecap="round"
            filter="url(#glowSoft)"
            className={codeHot ? "mf-animate-beam-delayed" : "opacity-25"}
          />
          <path
            d="M 4 70 C 90 70, 110 28, 216 28"
            stroke="#E8E8E8"
            strokeWidth="1.5"
            strokeLinecap="round"
            opacity={bought ? 0.9 : 0.2}
            className="mf-animate-beam-fast"
          />
          <path
            d="M 4 70 C 90 70, 110 112, 216 112"
            stroke="#C8C8C8"
            strokeWidth="1.5"
            strokeLinecap="round"
            opacity={codeHot ? 0.9 : 0.15}
            className="mf-animate-beam-fast-delay"
          />

          <circle cx="70" cy="70" r="4.5" fill="#F0F0F0" className="mf-node-pulse" filter="url(#glowSoft)" />
          <circle
            key={`node-blue-${step}`}
            cx="148"
            cy="34"
            r="4"
            fill="#FFFFFF"
            className={bought ? "mf-node-arrive mf-node-pulse-delay" : ""}
            filter="url(#glowSoft)"
            opacity={bought ? 1 : 0.25}
          />
          <circle
            key={`node-pink-${step}`}
            cx="148"
            cy="106"
            r="4"
            fill="#D4D4D4"
            className={codeHot ? "mf-node-arrive mf-node-pulse" : ""}
            filter="url(#glowSoft)"
            opacity={codeHot ? 1 : 0.25}
          />
        </svg>
      </div>

      {/* Badges */}
      <div className="flex w-full flex-col gap-2.5 sm:h-32 sm:w-52 sm:shrink-0 sm:justify-between sm:gap-0">
        <StatusBadge
          key={`${step}-order-${scene.order.title}-${scene.order.state}`}
          tone="sky"
          active={scene.order.state !== "idle"}
          loading={scene.order.state === "loading"}
          done={scene.order.state === "done"}
          icon={scene.order.icon}
          title={scene.order.title}
          sub={scene.order.sub}
          appear
        />
        <StatusBadge
          key={`${step}-code-${scene.code.title}-${scene.code.state}-${scene.code.otp ?? ""}`}
          tone="fuchsia"
          active={scene.code.state !== "idle"}
          loading={scene.code.state === "loading"}
          done={scene.code.state === "done"}
          icon={scene.code.icon}
          title={scene.code.title}
          sub={scene.code.otp && step >= 3 ? scene.code.otp : scene.code.sub}
          otp={Boolean(scene.code.otp && step >= 3)}
          appear
          delay
        />
      </div>
    </div>
  );
}

function StatusBadge({
  tone,
  active,
  loading,
  done,
  icon,
  title,
  sub,
  otp,
  appear,
  delay,
}: {
  tone: "sky" | "fuchsia";
  active: boolean;
  loading: boolean;
  done: boolean;
  icon: string;
  title: string;
  sub: string;
  otp?: boolean;
  appear?: boolean;
  delay?: boolean;
}) {
  const isSky = tone === "sky";
  const border = isSky ? "border-white/25" : "border-white/25";
  const bg = isSky ? "bg-white/10" : "bg-white/10";
  const iconBorder = isSky ? "border-white/30" : "border-white/30";
  const iconBg = isSky ? "bg-white/15" : "bg-white/15";
  const iconText = isSky ? "text-zinc-200" : "text-zinc-200";
  const subText = isSky ? "text-zinc-400" : "text-zinc-400";
  const glow = isSky
    ? "shadow-[0_0_28px_rgba(56,189,248,0.22)]"
    : "shadow-[0_0_28px_rgba(232,121,249,0.22)]";
  const glowHot = isSky
    ? "shadow-[0_0_40px_rgba(255,255,255,0.2)] border-white/50"
    : "shadow-[0_0_40px_rgba(255,255,255,0.2)] border-white/50";
  const enterClass = !appear
    ? ""
    : delay
      ? "mf-badge-in-delay"
      : isSky
        ? "mf-badge-in"
        : "mf-badge-in-fuchsia";

  return (
    <div
      className={`flex h-12 w-full items-center gap-3 rounded-xl border px-3.5 backdrop-blur-xl transition-all duration-500 sm:h-[3.25rem] ${border} ${bg} ${
        loading || done ? glowHot : glow
      } ${active ? "opacity-100 scale-100" : "opacity-55 scale-[0.98]"} ${
        loading ? "mf-badge-loading" : ""
      } ${done ? "mf-badge-pop" : ""} ${enterClass}`}
    >
      <span
        className={`relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-xs font-bold ${iconBorder} ${iconBg} ${iconText}`}
      >
        {loading ? <span className="mf-dots" aria-hidden /> : icon}
        {done && (
          <span className="pointer-events-none absolute inset-0 rounded-lg bg-white/20 mf-flash" />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <div className="mf-status-swap truncate text-xs font-semibold text-white">{title}</div>
        <div
          className={`mf-status-swap truncate text-[10px] ${subText} ${
            otp ? "font-mono tracking-[0.14em] text-white sm:tracking-[0.18em]" : ""
          }`}
        >
          {sub}
        </div>
      </div>
    </div>
  );
}
