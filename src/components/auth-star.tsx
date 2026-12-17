"use client";

import { useId } from "react";

/** Estrela pontilhada — mesma identidade do login Viralyze */
export function AuthStar({
  size = 22,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const clipId = `authStarClip-${uid}`;
  const dotsId = `authStarDots-${uid}`;
  const glowId = `authStarGlow-${uid}`;

  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden
    >
      <defs>
        <clipPath id={clipId}>
          <path
            d="M32 4
            C34.2 22 42 30 60 32
            C42 34 34.2 42 32 60
            C29.8 42 22 34 4 32
            C22 30 29.8 22 32 4Z"
          />
        </clipPath>
        <pattern
          id={dotsId}
          width="3.2"
          height="3.2"
          patternUnits="userSpaceOnUse"
        >
          <circle cx="1.1" cy="1.1" r="0.85" fill="#fff" />
        </pattern>
        <radialGradient id={glowId} cx="38%" cy="32%" r="65%">
          <stop offset="0%" stopColor="#fff" stopOpacity="1" />
          <stop offset="55%" stopColor="#d8d8d8" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#8a8a8a" stopOpacity="0.75" />
        </radialGradient>
      </defs>
      <path
        d="M32 4
          C34.2 22 42 30 60 32
          C42 34 34.2 42 32 60
          C29.8 42 22 34 4 32
          C22 30 29.8 22 32 4Z"
        fill={`url(#${glowId})`}
        opacity="0.35"
      />
      <g clipPath={`url(#${clipId})`}>
        <rect width="64" height="64" fill={`url(#${dotsId})`} />
      </g>
    </svg>
  );
}
