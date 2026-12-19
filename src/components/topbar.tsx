"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { signOut, useSession } from "next-auth/react";
import { formatBRL } from "@/lib/format";
import { MailFlowStar } from "./mailflow-logo";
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
    <header className="sticky top-0 z-30 grid h-16 w-full shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-white/[0.06] bg-[#050505]/85 px-3 backdrop-blur-xl md:px-5">
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-zinc-300 lg:hidden"
          onClick={onMenu}
          aria-label="Abrir menu"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
            <path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </button>
        <Link href="/app" className="flex shrink-0 items-center lg:hidden" aria-label="Início">
          <MailFlowStar size={28} />
        </Link>
      <div className="relative hidden w-full min-w-0 max-w-[340px] md:block">
        <svg
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500"
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden
        >
          <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.8" />
          <path d="m20 20-3.5-3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
        <input
          className="h-10 w-full rounded-xl border border-white/10 bg-white/[0.04] pr-3 text-sm text-white outline-none transition placeholder:text-zinc-500 focus:border-white/25"
          style={{ paddingLeft: 38 }}
          placeholder="Buscar Gmail, pedido ou código..."
          readOnly
          aria-label="Buscar Gmail, pedido ou código"
        />
      </div>
      </div>

      <div className="flex min-w-0 items-center justify-end gap-2 sm:gap-3">
        <a
          href="https://wa.me/5511960453298"
          target="_blank"
          rel="noopener noreferrer"
          title="Suporte no WhatsApp"
          className="flex shrink-0 items-center gap-2 rounded-full border border-[#25D366]/40 bg-[#25D366]/10 px-3 py-2 text-xs font-semibold text-[#25D366] transition hover:bg-[#25D366]/20 sm:text-sm"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
            <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21c5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2Zm0 18.15c-1.48 0-2.93-.4-4.2-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.22 8.22 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.25-8.24 4.54 0 8.24 3.7 8.24 8.24 0 4.55-3.7 8.24-8.24 8.24Zm4.52-6.17c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.13-.16.25-.64.81-.79.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.02-.38.11-.51.11-.11.25-.29.37-.43.13-.15.17-.25.25-.42.08-.16.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.22.25-.86.85-.86 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.14-1.18-.06-.11-.22-.17-.47-.29Z" />
          </svg>
          <span className="hidden lg:inline">Suporte</span>
        </a>
        <button
          type="button"
          onClick={onAddBalance}
          className="flex shrink-0 items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-2 transition hover:border-white/25"
          title="Adicionar saldo"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden className="text-zinc-300">
            <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.6" />
            <path
              d="M14.5 9.5c-.4-.9-1.3-1.4-2.5-1.4-1.4 0-2.4.7-2.4 1.8 0 2.5 5 1.4 5 4 0 1.1-1.1 1.9-2.6 1.9-1.3 0-2.3-.6-2.7-1.5M12 6.5v1.6m0 7.8v1.6"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
          <span className="text-xs font-semibold text-white sm:text-sm">{formatBRL(balance)}</span>
        </button>
        <button
          type="button"
          onClick={onAddBalance}
          className="hidden shrink-0 items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-xs font-semibold text-black transition hover:bg-zinc-200 sm:flex sm:text-sm"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
          Recarregar saldo
        </button>
        <NotificationsBell />
        <UserMenu />
      </div>
    </header>
  );
}

function UserMenu() {
  const { data } = useSession();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const name = (data?.user?.name || "Conta").split(" ")[0];

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 rounded-full px-1.5 py-1.5 text-sm font-medium text-white transition hover:bg-white/[0.05]"
        aria-expanded={open}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden className="text-zinc-300">
          <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.6" />
          <circle cx="12" cy="10" r="3" stroke="currentColor" strokeWidth="1.6" />
          <path d="M6.5 18.2c1.2-1.9 3.1-2.9 5.5-2.9s4.3 1 5.5 2.9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
        <span className="hidden max-w-[110px] truncate sm:inline">{name}</span>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden className="hidden text-zinc-500 sm:block">
          <path d="m6 9 6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-48 overflow-hidden rounded-xl border border-white/10 bg-[#0c0c0e]/95 p-1 shadow-2xl backdrop-blur-xl">
          {[
            { href: "/app/conta", label: "Minha conta" },
            { href: "/app/carteira", label: "Minha carteira" },
            { href: "/app/historico", label: "Histórico" },
            { href: "/app/api-keys", label: "Chaves de API" },
          ].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setOpen(false)}
              className="block rounded-lg px-3 py-2 text-sm text-zinc-300 transition hover:bg-white/[0.06] hover:text-white"
            >
              {item.label}
            </Link>
          ))}
          <button
            type="button"
            onClick={() => signOut({ callbackUrl: "/login" })}
            className="block w-full rounded-lg px-3 py-2 text-left text-sm text-red-400 transition hover:bg-red-500/10"
          >
            Sair
          </button>
        </div>
      )}
    </div>
  );
}
