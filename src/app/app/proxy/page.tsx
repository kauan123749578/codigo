"use client";

import { useEffect, useState } from "react";
import { formatBRL } from "@/lib/format";
import { CopyButton } from "@/components/copy-button";

type Product = {
  productId: number;
  displayName: string;
  type: string;
  protocol: string;
  stock: number;
  defaultDays: number;
  priceBrlCentavos: number;
  autoReplace?: { available: boolean; priceVnd: number } | null;
};

export default function ProxyPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<
    Array<{
      id: string;
      title: string;
      priceBrl: number;
      payload: { items?: Array<{ proxy?: string; host?: string; port?: number }> };
    }>
  >([]);
  const [qty, setQty] = useState<Record<number, number>>({});
  const [days, setDays] = useState<Record<number, number>>({});
  const [busy, setBusy] = useState<number | null>(null);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");

  function reload() {
    fetch("/api/proxy")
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
    setBusy(p.productId);
    setErr("");
    setMsg("");
    try {
      const res = await fetch("/api/proxy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: p.productId,
          days: days[p.productId] || p.defaultDays || 30,
          quantity: qty[p.productId] || 1,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErr(data.error || "Falha");
        return;
      }
      setMsg("Proxies entregues");
      reload();
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex w-full flex-col gap-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
          Rede
        </p>
        <h1
          className="mt-1 text-3xl font-semibold text-white md:text-4xl"
          style={{ fontFamily: "var(--font-syne), sans-serif" }}
        >
          Proxies
        </h1>
        <p className="mt-2 max-w-xl text-sm text-zinc-400">
          Proxies pra criação e automação de contas — datacenter e residencial.
        </p>
      </div>

      {msg && <p className="text-sm text-emerald-300">{msg}</p>}
      {err && <p className="text-sm text-red-300">{err}</p>}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {products.map((p) => (
          <div key={p.productId} className="mf-glass p-5">
            <p className="font-semibold capitalize text-white">{p.displayName}</p>
            <p className="mt-1 text-xs text-zinc-500">
              {p.protocol.toUpperCase()} · estoque {p.stock.toLocaleString("pt-BR")}
            </p>
            <p className="mt-3 text-2xl font-bold text-white">
              {formatBRL(p.priceBrlCentavos)}
            </p>
            <p className="text-[11px] text-zinc-500">
              a partir de {p.defaultDays} dias de garantia
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] text-zinc-500">Qtd</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  className="mf-input"
                  value={qty[p.productId] || 1}
                  onChange={(e) =>
                    setQty((q) => ({
                      ...q,
                      [p.productId]: Math.max(1, Number(e.target.value) || 1),
                    }))
                  }
                />
              </div>
              <div>
                <label className="text-[10px] text-zinc-500">Dias</label>
                <input
                  type="number"
                  min={1}
                  max={90}
                  className="mf-input"
                  value={days[p.productId] || p.defaultDays}
                  onChange={(e) =>
                    setDays((d) => ({
                      ...d,
                      [p.productId]: Math.max(1, Number(e.target.value) || 30),
                    }))
                  }
                />
              </div>
            </div>
            <button
              type="button"
              disabled={busy === p.productId || p.stock <= 0}
              onClick={() => buy(p)}
              className="mt-4 w-full rounded-xl bg-gradient-to-br from-white to-zinc-300 py-2.5 text-sm font-semibold text-black disabled:opacity-50"
            >
              {busy === p.productId ? "Comprando…" : "Comprar proxy"}
            </button>
          </div>
        ))}
      </div>

      <div>
        <h2 className="mb-3 text-sm font-semibold text-zinc-300">Seus proxies</h2>
        <div className="space-y-3">
          {orders.length === 0 && (
            <p className="text-sm text-zinc-500">Nenhuma compra ainda.</p>
          )}
          {orders.map((o) => (
            <div key={o.id} className="mf-panel p-4">
              <div className="mb-2 flex justify-between">
                <p className="text-sm text-white">{o.title}</p>
                <p className="text-sm">{formatBRL(o.priceBrl)}</p>
              </div>
              {(o.payload?.items || []).map((it, i) => {
                const line =
                  it.proxy ||
                  (it.host ? `${it.host}:${it.port}` : "");
                return (
                  <div
                    key={i}
                    className="mb-1 flex items-center gap-2 rounded-lg bg-black/25 px-3 py-2 font-mono text-[11px] text-zinc-200"
                  >
                    <span className="min-w-0 flex-1 truncate">{line}</span>
                    {line && <CopyButton value={line} />}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
