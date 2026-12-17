"use client";

import { useEffect, useMemo, useState } from "react";
import { formatBRL } from "@/lib/format";
import { ServiceIcon } from "@/lib/service-icons";

type Svc = {
  code: string;
  name: string;
  gmail: { priceBrlCentavos: number; stock: number; available: boolean };
  icloud: { priceBrlCentavos: number; stock: number; available: boolean } | null;
};

export default function LotePage() {
  const [services, setServices] = useState<Svc[]>([]);
  const [orders, setOrders] = useState<Array<{ id: string; title: string; quantity: number; priceBrl: number; createdAt: string; payload: { received?: number; requested?: number } }>>([]);
  const [loading, setLoading] = useState(true);
  const [service, setService] = useState("ig");
  const [domain, setDomain] = useState<"gmail.com" | "icloud.com">("gmail.com");
  const [quantity, setQuantity] = useState(10);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  function reload() {
    fetch("/api/lote")
      .then((r) => r.json())
      .then((d) => {
        setServices(d.services || []);
        setOrders(d.orders || []);
        if (d.services?.[0] && !d.services.find((s: Svc) => s.code === service)) {
          setService(d.services[0].code);
        }
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    reload();
  }, []);

  const selected = useMemo(
    () => services.find((s) => s.code === service),
    [services, service]
  );
  const offer =
    domain === "icloud.com" ? selected?.icloud : selected?.gmail;
  const total = offer ? offer.priceBrlCentavos * quantity : 0;

  async function buy() {
    setBusy(true);
    setErr("");
    setMsg("");
    try {
      const res = await fetch("/api/lote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ service, domain, quantity }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErr(data.error || "Falha");
        return;
      }
      setMsg(`Lote ok · ${data.order?.quantity ?? quantity} caixas liberadas`);
      reload();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex w-full flex-col gap-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
          Volume
        </p>
        <h1
          className="mt-1 text-3xl font-semibold text-white md:text-4xl"
          style={{ fontFamily: "var(--font-syne), sans-serif" }}
        >
          Aluguel em lote
        </h1>
        <p className="mt-2 max-w-xl text-sm text-zinc-400">
          Alugue de 5 a 100 caixas de uma vez (OTP Gmail/iCloud). Ideal pra
          volume — entrega parcial estorna o que faltar.
        </p>
      </div>

      <div className="mf-glass grid gap-5 p-5 md:grid-cols-2">
        <div className="space-y-4">
          <label className="block text-xs text-zinc-500">Serviço</label>
          <select
            className="mf-input"
            value={service}
            onChange={(e) => setService(e.target.value)}
            disabled={loading}
          >
            {services.map((s) => (
              <option key={s.code} value={s.code}>
                {s.name}
              </option>
            ))}
          </select>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setDomain("gmail.com")}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                domain === "gmail.com"
                  ? "bg-white text-black"
                  : "border border-white/10 text-zinc-400"
              }`}
            >
              @gmail.com
            </button>
            <button
              type="button"
              disabled={!selected?.icloud}
              onClick={() => setDomain("icloud.com")}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold disabled:opacity-40 ${
                domain === "icloud.com"
                  ? "bg-white text-black"
                  : "border border-white/10 text-zinc-400"
              }`}
            >
              @icloud.com
            </button>
          </div>

          <label className="block text-xs text-zinc-500">
            Quantidade ({quantity})
          </label>
          <input
            type="range"
            min={5}
            max={100}
            step={5}
            value={quantity}
            onChange={(e) => setQuantity(Number(e.target.value))}
            className="w-full"
          />
          <input
            type="number"
            min={5}
            max={100}
            className="mf-input"
            value={quantity}
            onChange={(e) =>
              setQuantity(Math.min(100, Math.max(5, Number(e.target.value) || 5)))
            }
          />
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-black/20 p-4">
          <div className="flex items-center gap-3">
            {selected && <ServiceIcon code={selected.code} name={selected.name} />}
            <div>
              <p className="font-semibold text-white">{selected?.name || "—"}</p>
              <p className="text-xs text-zinc-500">
                {offer
                  ? `${formatBRL(offer.priceBrlCentavos)} / caixa · estoque ${offer.stock.toLocaleString("pt-BR")}`
                  : "Indisponível"}
              </p>
            </div>
          </div>
          <div className="mt-6">
            <p className="text-xs uppercase tracking-wider text-zinc-500">Total</p>
            <p className="text-3xl font-bold text-white">{formatBRL(total)}</p>
            <button
              type="button"
              disabled={busy || !offer?.available}
              onClick={buy}
              className="mt-4 w-full rounded-xl bg-gradient-to-br from-white to-zinc-300 py-3 text-sm font-semibold text-black disabled:opacity-50"
            >
              {busy ? "Comprando lote…" : `Alugar ${quantity} caixas`}
            </button>
            {msg && <p className="mt-2 text-sm text-emerald-300">{msg}</p>}
            {err && <p className="mt-2 text-sm text-red-300">{err}</p>}
          </div>
        </div>
      </div>

      <div>
        <h2 className="mb-3 text-sm font-semibold text-zinc-300">Últimos lotes</h2>
        <div className="space-y-2">
          {orders.length === 0 && (
            <p className="text-sm text-zinc-500">Nenhum lote ainda.</p>
          )}
          {orders.map((o) => (
            <div
              key={o.id}
              className="mf-panel flex items-center justify-between px-4 py-3"
            >
              <div>
                <p className="text-sm font-medium text-white">{o.title}</p>
                <p className="text-[11px] text-zinc-500">
                  {new Date(o.createdAt).toLocaleString("pt-BR")}
                </p>
              </div>
              <p className="text-sm font-semibold text-white">
                {formatBRL(o.priceBrl)}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
