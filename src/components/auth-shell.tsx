"use client";

import dynamic from "next/dynamic";
import { Inter } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import { AuthDust, AuthOrbit } from "@/components/auth-orbit";
import { AuthStar } from "@/components/auth-star";

const AuthFloatingBrands = dynamic(
  () => import("@/components/auth-floating-brands").then((m) => m.AuthFloatingBrands),
  { ssr: false }
);

const inter = Inter({ subsets: ["latin"], display: "swap" });
const wide = { fontFamily: "var(--font-syne), sans-serif" };

/** Preenchimento pontilhado do destaque, na mesma textura da estrela. */
const halftone = {
  color: "transparent",
  backgroundImage:
    "radial-gradient(circle, #f4f4f5 1px, transparent 1.35px), linear-gradient(180deg, rgba(212,212,216,0.5), rgba(161,161,170,0.22))",
  backgroundSize: "3px 3px, 100% 100%",
  WebkitBackgroundClip: "text",
  backgroundClip: "text",
};

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
  tagline = "Gmail",
  highlight = "aquecidos",
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
  tagline?: string;
  highlight?: string;
}) {
  return (
    <div
      className={`${inter.className} relative flex min-h-dvh w-full flex-col overflow-x-hidden bg-[#060608] lg:flex-row`}
    >
      <section className="relative flex h-[52dvh] min-h-[370px] w-full shrink-0 flex-col overflow-hidden px-6 py-5 lg:sticky lg:top-0 lg:h-dvh lg:min-h-[560px] lg:w-[55%] lg:self-start lg:py-9 lg:pl-11 lg:pr-[6vw]">
        <div
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_48%_40%,rgba(255,255,255,0.07),transparent_55%)]"
          aria-hidden
        />
        <AuthDust />

        <div className="relative z-10 flex items-center gap-3">
          <AuthStar size={22} className="drop-shadow-[0_0_10px_rgba(255,255,255,0.35)]" />
          <span
            className="text-base font-extrabold tracking-[0.06em] text-[#f0f0f0] drop-shadow-[0_0_12px_rgba(255,255,255,0.25)]"
            style={{ fontFamily: "var(--font-orbitron), sans-serif" }}
          >
            ZayonOTP
          </span>
        </div>

        {/* palco quadrado: tudo dentro é proporcional, sem distorcer */}
        <div className="relative z-10 min-h-0 flex-1 [container-type:size] lg:-mb-2 lg:-mt-6">
          <div className="absolute left-1/2 top-1/2 aspect-square w-[min(100cqw,100cqh)] -translate-x-1/2 -translate-y-1/2">
            <div className="absolute inset-0 rounded-full border border-white/[0.09]" aria-hidden />
            <div className="absolute inset-[23%] rounded-full border border-white/[0.11]" aria-hidden />
          </div>
          <div className="pointer-events-none absolute left-1/2 top-1/2 z-[3] grid aspect-square w-[min(100cqw,100cqh,680px)] -translate-x-1/2 -translate-y-1/2 place-items-center drop-shadow-[0_0_28px_rgba(255,255,255,0.08)]">
            <AuthOrbit />
          </div>
          {/* os ícones alternam entre z atrás e à frente da estrela */}
          <AuthFloatingBrands />
        </div>

        <div className="relative z-10 mf-login-fade">
          <h1
            className="text-[clamp(1.6rem,min(4.4vw,7vh),4.25rem)] font-extrabold leading-[1.02] tracking-[-0.03em] text-white"
            style={wide}
          >
            <span className="block">{tagline}</span>
            <span className="block pb-[0.08em]" style={halftone}>
              {highlight}
            </span>
          </h1>
          <p className="mt-2 text-[10px] font-medium tracking-[0.24em] text-[#9A9AA3] lg:mt-4 lg:text-xs">
            RÁPIDO&ensp;•&ensp;SEGURO&ensp;•&ensp;SEM COMPLICAÇÃO
          </p>
        </div>
      </section>

      <section className="relative flex w-full flex-1 flex-col items-center bg-white px-6 pb-12 pt-8 selection:bg-[#0A0A0C] selection:text-white lg:min-h-dvh lg:w-[45%] lg:justify-center lg:px-14 lg:py-10">
        {/* borda curva que avança sobre o painel preto */}
        <svg
          className="pointer-events-none absolute inset-y-0 right-full hidden h-full w-[5.5vw] translate-x-px text-white lg:block"
          viewBox="0 0 62 660"
          preserveAspectRatio="none"
          aria-hidden
        >
          <path
            fill="currentColor"
            d="M28 0C45 60 58 120 58 190C58 300 4 400 4 510C4 570 13 620 20 660H62V0Z"
          />
        </svg>

        <div className="w-full max-w-[380px]">
          <h2
            className="mf-login-fade text-[2.25rem] font-extrabold tracking-tight text-[#0A0A0C] lg:text-[2.6rem]"
            style={wide}
          >
            {title}
          </h2>
          <p className="mf-login-fade mt-2 text-[0.95rem] text-[#52525B]" style={{ animationDelay: "50ms" }}>
            {subtitle}
          </p>
          <div className="mf-login-fade mt-8" style={{ animationDelay: "100ms" }}>
            {children}
          </div>
          <div className="mf-login-fade mt-8" style={{ animationDelay: "140ms" }}>
            {footer}
          </div>
        </div>
      </section>
    </div>
  );
}

const fieldIcons = {
  mail: "M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm-.5 1.5L12 13l8.500-6.500",
  lock: "M6 11h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1Zm2 0V7.500a4 4 0 0 1 8 0V11",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7.500 8c.8-3.500 3.800-5 7.500-5s6.700 1.500 7.500 5",
};

export function AuthField({
  label,
  hint,
  icon,
  children,
}: {
  label: string;
  hint?: string;
  icon?: keyof typeof fieldIcons;
  children: ReactNode;
}) {
  return (
    <div>
      <label className="mb-1.5 block text-sm font-semibold text-[#1F2937]">{label}</label>
      <div className={`relative ${icon ? "[&_input]:pl-11" : ""}`}>
        {children}
        {icon ? (
          <svg
            className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#6B7280]"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
          >
            <path d={fieldIcons[icon]} />
          </svg>
        ) : null}
      </div>
      {hint ? <p className="mt-1.5 text-[11px] text-zinc-500">{hint}</p> : null}
    </div>
  );
}

export const authInputClassName =
  "h-12 w-full rounded-xl border border-zinc-300 bg-white px-4 text-[15px] text-[#0A0A0C] outline-none transition placeholder:text-zinc-400 focus:border-zinc-900 focus:shadow-[0_0_0_3px_rgba(24,24,27,0.08)] autofill:shadow-[inset_0_0_0_40px_#fff]";

export function AuthPrimaryButton({
  loading,
  children,
}: {
  loading?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="submit"
      disabled={loading}
      className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#0A0A0C] text-[0.98rem] font-semibold text-white transition hover:bg-[#18181b] hover:shadow-[0_10px_28px_rgba(0,0,0,0.18)] disabled:opacity-60"
    >
      {children}
    </button>
  );
}

export function AuthLinks({
  leftHref,
  leftLabel,
  prefix = "Não tem uma conta?",
}: {
  leftHref: string;
  leftLabel: string;
  prefix?: string;
}) {
  return (
    <p className="text-center text-sm text-zinc-500">
      {prefix}{" "}
      <Link
        href={leftHref}
        className="font-semibold text-[#0a0a0a] underline underline-offset-4"
      >
        {leftLabel}
      </Link>
    </p>
  );
}
