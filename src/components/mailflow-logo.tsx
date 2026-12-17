"use client";

import Link from "next/link";

export function MailFlowStar({ size = 36 }: { size?: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/zayon-logo.png"
      alt=""
      width={size}
      height={size}
      className="object-contain drop-shadow-[0_0_10px_rgba(255,255,255,0.55)]"
      style={{ width: size, height: size }}
    />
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
      <span className="relative flex h-10 w-10 shrink-0 items-center justify-center">
        <MailFlowStar size={collapsed ? 40 : 40} />
      </span>
      {!collapsed && (
        <div className="min-w-0 leading-tight">
          <div className="truncate text-[1.05rem] font-bold tracking-tight text-white">
            ZayonOTP
          </div>
          <div className="truncate text-[11px] text-zinc-500">Códigos OTP</div>
        </div>
      )}
    </Link>
  );
}
