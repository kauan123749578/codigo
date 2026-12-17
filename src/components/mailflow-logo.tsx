"use client";

import Link from "next/link";
import { useId } from "react";

export function MailFlowStar({ size = 36 }: { size?: number }) {
  const uid = useId().replace(/:/g, "");
  const gradId = `mfStarGrad-${uid}`;
  const glowId = `mfStarGlow-${uid}`;

  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden>
      <defs>
        <linearGradient
          id={gradId}
          x1="6"
          y1="4"
          x2="42"
          y2="44"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#FFFFFF" />
          <stop offset="0.55" stopColor="#D4D4D4" />
          <stop offset="1" stopColor="#8A8A8A" />
        </linearGradient>
        <filter id={glowId} x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="2.2" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <path
        filter={`url(#${glowId})`}
        fill={`url(#${gradId})`}
        d="M24 4.5 28.8 16.8 42 18.2 32.2 27.3 35 40.5 24 34.2 13 40.5 15.8 27.3 6 18.2 19.2 16.8 24 4.5Z"
      />
    </svg>
  );
}

export function MailFlowLogo({
  collapsed = false,
  onClick,
}: {
  collapsed?: boolean;
  onClick?: () => void;
}) {
  return (
    <Link
      href="/app"
      onClick={onClick}
      className={`flex min-w-0 items-center gap-2.5 overflow-hidden ${
        collapsed ? "justify-center" : ""
      }`}
    >
      <span className="relative flex h-9 w-9 shrink-0 items-center justify-center">
        <MailFlowStar size={collapsed ? 28 : 32} />
      </span>
      {!collapsed && (
        <div className="min-w-0 leading-tight">
          <div className="truncate text-[1.05rem] font-bold tracking-tight text-white">
            MailFlow
          </div>
          <div className="truncate text-[11px] text-zinc-500">OTP em fluxo</div>
        </div>
      )}
    </Link>
  );
}
