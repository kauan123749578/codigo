"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type Result = { id: string; title: string; detail: string; codes: string[]; href: string };

type GmailOrder = {
  id: string;
  serviceName: string;
  domain: string;
  email: string | null;
  otp: Array<{ code: string }>;
};

type PhoneOrder = {
  id: string;
  title: string;
  payload?: { phone?: string | null; code?: string | null; codes?: string[]; service?: { name?: string } };
};

export function TopbarSearch() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Result[] | null>(null);
  const loading = useRef(false);
  const box = useRef<HTMLDivElement>(null);

  async function ensureLoaded() {
    if (items || loading.current) return;
    loading.current = true;
    const [g, p] = await Promise.all([
      fetch("/api/orders").then((r) => r.json()).catch(() => ({})),
      fetch("/api/phone?orders=1").then((r) => r.json()).catch(() => ({})),
    ]);
    const gmail: Result[] = ((g.orders || []) as GmailOrder[]).map((o) => ({
      id: o.id,
      title: o.email || "Gerando e-mail…",
      detail: `${o.serviceName} · ${o.domain === "icloud.com" ? "iCloud" : "Gmail"}`,
      codes: o.otp.map((c) => c.code),
      href: "/app/pedidos",
    }));
    const phones: Result[] = ((p.orders || []) as PhoneOrder[]).map((o) => ({
      id: o.id,
      title: o.payload?.phone || "Buscando número…",
      detail: `${o.payload?.service?.name || o.title} · SMS`,
      codes: o.payload?.codes?.length ? o.payload.codes : o.payload?.code ? [o.payload.code] : [],
      href: "/app/pedidos",
    }));
    setItems([...gmail, ...phones]);
    loading.current = false;
  }

  useEffect(() => {
    function onDown(e: MouseEvent) {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const term = q.trim().toLowerCase();
  const results =
    term && items
      ? items
          .filter((r) =>
            [r.title, r.detail, r.id, ...r.codes].some((v) => v.toLowerCase().includes(term))
          )
          .slice(0, 8)
      : [];

  function go(href: string) {
    setOpen(false);
    setQ("");
    router.push(href);
  }

  return (
    <div ref={box} className="relative hidden w-full min-w-0 max-w-[340px] md:block">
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
        aria-label="Buscar Gmail, pedido ou código"
        value={q}
        onFocus={() => {
          ensureLoaded();
          setOpen(true);
        }}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
          ensureLoaded();
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
          if (e.key === "Enter" && results[0]) go(results[0].href);
        }}
      />
      {open && term && (
        <div className="absolute left-0 right-0 top-12 z-50 overflow-hidden rounded-xl border border-white/10 bg-[#0b0b0b] shadow-2xl">
          {!items ? (
            <p className="px-4 py-3 text-sm text-zinc-500">Buscando…</p>
          ) : results.length === 0 ? (
            <p className="px-4 py-3 text-sm text-zinc-500">Nada encontrado para “{q.trim()}”.</p>
          ) : (
            <ul className="max-h-80 overflow-y-auto py-1">
              {results.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => go(r.href)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition hover:bg-white/[0.05]"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-mono text-[13px] text-white">{r.title}</span>
                      <span className="block truncate text-xs text-zinc-500">{r.detail}</span>
                    </span>
                    {r.codes[0] && (
                      <span className="shrink-0 rounded-md border border-violet-400/40 bg-violet-500/10 px-2 py-0.5 font-mono text-xs text-violet-300">
                        {r.codes[r.codes.length - 1]}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
