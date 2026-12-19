"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import type { ReactNode } from "react";
import { AuthStar } from "@/components/auth-star";

const AuthDust = dynamic(
  () => import("@/components/auth-orbit").then((m) => m.AuthDust),
  { ssr: false }
);
const AuthOrbit = dynamic(
  () => import("@/components/auth-orbit").then((m) => m.AuthOrbit),
  { ssr: false }
);
const AuthFloatingBrands = dynamic(
  () =>
    import("@/components/auth-floating-brands").then((m) => m.AuthFloatingBrands),
  { ssr: false }
);

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
  tagline = (
    <>
      Códigos no
      <br />
      fluxo.
    </>
  ),
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
  tagline?: ReactNode;
}) {
  return (
    <div className="relative flex min-h-screen min-h-dvh w-full flex-col overflow-hidden bg-black lg:flex-row">
      {/* Visual — topo no mobile, esquerda no desktop */}
      <section className="relative flex min-h-[260px] h-[36dvh] w-full shrink-0 flex-col justify-between overflow-hidden px-5 py-[22px] sm:px-6 lg:h-auto lg:min-h-screen lg:w-[52%] lg:px-10 lg:py-10 xl:w-[54%] xl:px-14">
        <div className="pointer-events-none absolute inset-0" aria-hidden>
          <div
            className="absolute inset-0"
            style={{
              background:
                "radial-gradient(circle at 50% 42%, rgba(255,255,255,0.09) 0%, transparent 42%), radial-gradient(ellipse 70% 55% at 48% 42%, rgba(255,255,255,0.05) 0%, transparent 58%), linear-gradient(165deg, #050505 0%, #000 48%, #080808 100%)",
            }}
          />
          <div
            className="absolute inset-0 opacity-[0.12] lg:opacity-[0.18]"
            style={{
              backgroundImage:
                "linear-gradient(rgba(255,255,255,0.045) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.045) 1px, transparent 1px)",
              backgroundSize: "64px 64px",
              maskImage:
                "radial-gradient(ellipse 65% 55% at 50% 42%, black 10%, transparent 72%)",
              transform: "perspective(900px) rotateX(58deg) scale(1.35)",
              transformOrigin: "50% 40%",
            }}
          />
          <div className="absolute left-1/2 top-[46%] h-[min(68vw,280px)] w-[min(68vw,280px)] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/[0.06] mf-login-ring lg:top-[42%] lg:h-[min(88%,620px)] lg:w-[min(88%,620px)]" />
          <div className="absolute left-1/2 top-[46%] h-[min(45vw,180px)] w-[min(45vw,180px)] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/[0.08] mf-login-ring-delay lg:top-[42%] lg:h-[min(58%,400px)] lg:w-[min(58%,400px)]" />
          <div
            className="absolute left-1/2 top-[46%] z-[1] h-[min(68vw,280px)] w-[min(68vw,280px)] -translate-x-1/2 -translate-y-1/2 rounded-full mf-login-aura lg:top-[42%] lg:h-[min(78%,560px)] lg:w-[min(78%,560px)]"
            style={{
              background:
                "radial-gradient(circle, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0.06) 28%, rgba(255,255,255,0.02) 48%, transparent 70%)",
            }}
          />
          <div
            className="absolute inset-0 z-[2]"
            style={{
              background:
                "radial-gradient(ellipse 75% 70% at 50% 42%, transparent 35%, rgba(0,0,0,0.55) 100%), linear-gradient(180deg, rgba(0,0,0,0.35) 0%, transparent 18%, transparent 72%, rgba(0,0,0,0.55) 100%)",
            }}
          />
          <AuthDust />
        </div>

        <div className="relative z-10 flex items-center gap-3">
          <AuthStar size={22} className="drop-shadow-[0_0_10px_rgba(255,255,255,0.35)]" />
          <span
            className="text-base font-extrabold tracking-[0.06em] text-[#f0f0f0] drop-shadow-[0_0_12px_rgba(255,255,255,0.25)]"
            style={{ fontFamily: "var(--font-orbitron), sans-serif" }}
          >
            ZayonOTP
          </span>
        </div>

        <div className="pointer-events-none absolute left-1/2 top-[46%] z-[3] grid h-[min(68vw,280px)] w-[min(68vw,280px)] -translate-x-1/2 -translate-y-1/2 place-items-center drop-shadow-[0_0_28px_rgba(255,255,255,0.08)] lg:top-[42%] lg:h-[min(70%,500px)] lg:w-[min(70%,500px)]">
          <AuthOrbit />
        </div>

        {/* acima da estrela pra aparecer no mobile também */}
        <AuthFloatingBrands />

        <div
          className="relative z-10 mf-login-fade self-center whitespace-nowrap text-center text-[min(calc((100vw-48px)/18),2rem)] font-extrabold leading-[0.98] tracking-tight lg:mb-[9vh] lg:text-[clamp(1rem,calc(2.9vw-6px),3.4rem)]"
          style={{ fontFamily: "var(--font-syne), sans-serif", letterSpacing: "-0.045em" }}
        >
          <span
            aria-hidden
            className="mf-tagline-outline pointer-events-none absolute left-1/2 top-1/2 text-[1.4em]"
            style={{ color: "transparent", WebkitTextStroke: "1px rgba(255,255,255,0.2)" }}
          >
            {tagline}
          </span>
          <h1
            className="mf-tagline relative"
            style={{
              color: "transparent",
              backgroundImage:
                "radial-gradient(circle, #f2f2f2 0.85px, transparent 0.95px), linear-gradient(100deg, #5e5e5e 0%, #5e5e5e 38%, #e6e6e6 50%, #5e5e5e 62%, #5e5e5e 100%)",
              backgroundSize: "3px 3px, 260% 100%",
              WebkitBackgroundClip: "text",
              backgroundClip: "text",
            }}
          >
            {tagline}
          </h1>
        </div>
      </section>

      {/* Formulário — sheet branco embaixo no mobile */}
      <section className="relative flex w-full flex-1 flex-col items-stretch justify-start border-t border-zinc-200 bg-white px-[22px] pb-12 pt-8 sm:px-8 lg:min-h-screen lg:w-[48%] lg:items-center lg:justify-center lg:border-t-0 lg:px-14 lg:py-10 xl:w-[46%] xl:px-20">
        <div className="relative mx-auto w-full max-w-[400px]">
          <h2
            className="mf-login-fade text-[2.15rem] font-extrabold tracking-tight text-[#0a0a0a] sm:text-[2.35rem] lg:text-[2.5rem]"
            style={{ fontFamily: "var(--font-syne), sans-serif" }}
          >
            {title}
          </h2>
          <p
            className="mf-login-fade mt-2 text-[0.98rem] text-[#6b6b73]"
            style={{ animationDelay: "50ms" }}
          >
            {subtitle}
          </p>

          <div className="mf-login-fade mt-7 lg:mt-8" style={{ animationDelay: "100ms" }}>
            {children}
          </div>

          <div className="mf-login-fade mt-7 lg:mt-8" style={{ animationDelay: "140ms" }}>
            {footer}
          </div>
        </div>
      </section>
    </div>
  );
}

export function AuthField({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label className="mb-1.5 block text-sm font-semibold text-[#111]">{label}</label>
      {children}
      {hint ? <p className="mt-1.5 text-[11px] text-zinc-500">{hint}</p> : null}
    </div>
  );
}

export const authInputClassName =
  "h-12 w-full rounded-xl border border-zinc-300 bg-white px-4 text-[15px] text-[#111] outline-none transition placeholder:text-zinc-400 focus:border-zinc-900 focus:shadow-[0_0_0_3px_rgba(24,24,27,0.08)]";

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
      className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#0a0a0a] text-[0.98rem] font-semibold text-white transition hover:bg-[#18181b] hover:shadow-[0_10px_28px_rgba(0,0,0,0.18)] disabled:opacity-60"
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
