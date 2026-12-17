"use client";

import { formatBRL } from "@/lib/format";
import { NotificationsBell } from "./notifications-bell";

export function Topbar({
  balance,
  onMenu,
  onAddBalance,
}: {
  balance: number;
  onMenu?: () => void;
  onAddBalance?: () => void;
}) {
  return (
    <header className="sticky top-0 z-20 flex w-full items-center gap-2 border-b border-white/[0.06] bg-black/60 px-3 py-3 backdrop-blur-xl sm:gap-3 md:gap-4 md:px-6 md:py-4">
      <button
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#0d0d0f] text-zinc-300 lg:hidden"
        onClick={onMenu}
        aria-label="Abrir menu"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
          <path
            d="M4 7h16M4 12h16M4 17h16"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      </button>

      <div className="relative min-w-0 flex-1">
        <svg
          className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-zinc-500 sm:left-4"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden
        >
          <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.6" />
          <path
            d="m20 20-3.5-3.5"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
        <input
          className="h-10 w-full rounded-full border border-white/10 bg-white/[0.04] pr-3 text-sm text-white outline-none backdrop-blur-xl transition placeholder:text-zinc-500 focus:border-white/25 focus:shadow-[0_0_0_1px_rgba(255,255,255,0.12)] sm:h-11 sm:pr-4"
          style={{ paddingLeft: 40 }}
          placeholder="Buscar Gmail, pedido ou código"
          readOnly
          aria-label="Buscar Gmail, pedido ou código"
        />
      </div>

      <NotificationsBell />

      <button
        type="button"
        onClick={onAddBalance}
        className="flex shrink-0 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-2 backdrop-blur-xl transition hover:border-white/25 sm:gap-2 sm:px-3"
      >
        <span className="mf-balance-pulse text-xs font-semibold sm:text-sm">
          {formatBRL(balance)}
        </span>
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-white to-zinc-400 text-sm font-bold text-black">
          +
        </span>
      </button>
    </header>
  );
}
