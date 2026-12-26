"use client";

/** Logo ZayonOTP */
export function AuthStar({
  size = 22,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/zayon-logo.png"
      alt=""
      width={size}
      height={size}
      className={`object-contain drop-shadow-[0_0_12px_rgba(255,255,255,0.6)] ${className}`}
      style={{ width: size, height: size }}
    />
  );
}
