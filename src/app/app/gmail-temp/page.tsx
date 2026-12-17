"use client";

import { useEffect, useState } from "react";
import { formatBRL } from "@/lib/format";
import { CopyButton } from "@/components/copy-button";

type Product = {
  warehouse: number;
  code: string;
  name: string;
  description?: string;
  delivers: string[];
  stock: number;
  available: boolean;
  maxQty: number;
  priceBrlCentavos: number;
};

type Item = {
  email?: string;
  password?: string;
  loginUrl?: string;
  inboxUrl?: string;
  twofa?: string;
};

export default function GmailTempPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<
    Array<{ id: string; title: string; priceBrl: number; createdAt: string; payload: { items?: Item[] } }>
  >([]);
  const [qty, setQty] = useState<Record<number, number>>({});
  const [busy, setBusy] = useState<number | null>(null);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");

  function reload() {
    fetch("/api/mailshop")
      .then((r) => r.json())
      .then((d) => {
        setProducts(d.products || []);
        setOrders(d.orders || []);
      });
  }

  useEffect(() => {
    reload();
  }, []);

  async function buy(p: Product) {
    setBusy(p.warehouse);
    setErr("");
    setMsg("");
    try {
      const quantity = qty[p.warehouse] || 1;
      const res = await fetch("/api/mailshop", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ warehouse: p.warehouse, product: p.code, quantity }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErr(data.error || "Falha");
        return;
      }
      setMsg(`Entregue · ${quantity} conta(s)`);
      reload();
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex w-full flex-col gap-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-amber-300/80">
          Contas
        </p>
        <h1
          className="mt-1 text-3xl font-semibold text-white md:text-4xl"
          style={{ fontFamily: "var(--font-syne), sans-serif" }}
        >
          Gmail temporário
        </h1>
        <p className="mt-2 max-w-xl text-sm text-zinc-400">
          Conta Gmail completa (e-mail + senha, cookies/login). Diferente da
          caixa OTP — você leva a conta.
        </p>
      </div>

      {msg && <p className="text-sm text-emerald-300">{msg}</p>}
      {err && <p className="text-sm text-red-300">{err}</p>}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {products.map((p) => (
          <div key={p.warehouse} className="mf-glass flex flex-col p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-semibold text-white">{p.name}</p>
                <p className="mt-1 text-xs text-zinc-500 line-clamp-2">
                  {p.description || p.delivers.join(" · ")}
                </p>
              </div>
              <span className="rounded-lg border border-white/10 px-2 py-1 text-[10px] text-zinc-400">
                #{p.warehouse}
              </span>
            </div>
            <p className="mt-4 text-2xl font-bold text-white">
              {formatBRL(p.priceBrlCentavos)}
            </p>
            <p className="text-xs text-zinc-500">
              estoque {p.stock.toLocaleString("pt-BR")} · máx {p.maxQty}
            </p>
            <div className="mt-4 flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={p.maxQty}
                className="mf-input w-20"
                value={qty[p.warehouse] || 1}
                onChange={(e) =>
                  setQty((q) => ({
                    ...q,
                    [p.warehouse]: Math.min(
                      p.maxQty,
                      Math.max(1, Number(e.target.value) || 1)
                    ),
                  }))
                }
              />
              <button
                type="button"
                disabled={!p.available || busy === p.warehouse}
                onClick={() => buy(p)}
                className="flex-1 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 py-2.5 text-sm font-semibold text-black disabled:opacity-50"
              >
                {busy === p.warehouse ? "Comprando…" : "Comprar"}
              </button>
            </div>
          </div>
        ))}
      </div>

      <div>
        <h2 className="mb-3 text-sm font-semibold text-zinc-300">Suas contas</h2>
        <div className="space-y-3">
          {orders.length === 0 && (
            <p className="text-sm text-zinc-500">Nenhuma compra ainda.</p>
          )}
          {orders.map((o) => (
            <div key={o.id} className="mf-panel p-4">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-sm font-medium text-white">{o.title}</p>
                <p className="text-sm text-zinc-300">{formatBRL(o.priceBrl)}</p>
              </div>
              <div className="space-y-2">
                {(o.payload?.items || []).map((it, i) => (
                  <div
                    key={i}
                    className="flex flex-wrap items-center gap-2 rounded-xl bg-black/25 px-3 py-2 text-xs"
                  >
                    <span className="font-mono text-zinc-200">{it.email}</span>
                    <span className="font-mono text-zinc-400">{it.password}</span>
                    {it.email && (
                      <CopyButton value={`${it.email}:${it.password || ""}`} />
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
