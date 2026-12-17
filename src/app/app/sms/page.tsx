"use client";

import { useEffect, useState } from "react";
import { formatBRL } from "@/lib/format";
import { ServiceIcon } from "@/lib/service-icons";
import { CopyButton } from "@/components/copy-button";

type PhoneService = {
  code: string;
  name: string;
  fromPriceBrlCentavos: number | null;
  fromIso: string | null;
  countries: number | null;
};

type Country = {
  iso: string;
  name: string;
  callingCode?: string;
  priceBrlCentavos: number;
  priceVnd: number;
  stock: number;
  rank?: string;
};

export default function SmsPage() {
  const [services, setServices] = useState<PhoneService[]>([]);
  const [orders, setOrders] = useState<
    Array<{
      id: string;
      title: string;
      priceBrl: number;
      status: string;
      payload: { phone?: string; code?: string | null; status?: string } | Array<{ phone?: string; code?: string | null }>;
    }>
  >([]);
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [countries, setCountries] = useState<Country[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");

  function reload() {
    const qs = q ? `?q=${encodeURIComponent(q)}` : "";
    fetch(`/api/phone${qs}`)
      .then((r) => r.json())
      .then((d) => {
        setServices(d.services || []);
        setOrders(d.orders || []);
      });
  }

  useEffect(() => {
    reload();
  }, []);

  useEffect(() => {
    if (!selected) {
      setCountries([]);
      return;
    }
    fetch(`/api/phone?service=${encodeURIComponent(selected)}`)
      .then((r) => r.json())
      .then((d) => setCountries(d.countries || []));
  }, [selected]);

  async function rent(c: Country) {
    if (!selected) return;
    setBusy(true);
    setErr("");
    setMsg("");
    try {
      const res = await fetch("/api/phone", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          service: selected,
          country: c.iso,
          maxPriceVnd: c.priceVnd,
          quantity: 1,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErr(data.error || "Falha");
        return;
      }
      const phone =
        data.order?.payload?.phone ||
        (Array.isArray(data.order?.payload)
          ? data.order.payload[0]?.phone
          : null);
      setMsg(phone ? `Número: ${phone}` : "Número alugado");
      reload();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex w-full flex-col gap-6">
      <div>
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
          NOVO · OTP SMS
        </div>
        <h1
          className="mt-2 text-3xl font-semibold text-white md:text-4xl"
          style={{ fontFamily: "var(--font-syne), sans-serif" }}
        >
          Alugar número
        </h1>
        <p className="mt-2 max-w-xl text-sm text-zinc-400">
          Números de vários países pra receber SMS de verificação (Telegram,
          WhatsApp, OpenAI…).
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          className="mf-input flex-1"
          placeholder="Buscar serviço…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && reload()}
        />
        <button
          type="button"
          onClick={reload}
          className="rounded-xl border border-white/10 px-4 py-2 text-sm text-zinc-300"
        >
          Buscar
        </button>
      </div>

      {msg && <p className="text-sm text-emerald-300">{msg}</p>}
      {err && <p className="text-sm text-red-300">{err}</p>}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Serviços
          </h2>
          {services.map((s) => (
            <button
              key={s.code}
              type="button"
              onClick={() => setSelected(s.code)}
              className={`flex w-full items-center gap-3 rounded-xl border px-3 py-3 text-left transition ${
                selected === s.code
                  ? "border-emerald-400/40 bg-emerald-500/10"
                  : "border-white/10 bg-white/[0.03] hover:border-white/20"
              }`}
            >
              <ServiceIcon code={s.code} name={s.name} size={18} className="h-9 w-9 rounded-xl" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-white">{s.name}</p>
                <p className="text-[11px] text-zinc-500">
                  a partir de{" "}
                  {s.fromPriceBrlCentavos
                    ? formatBRL(s.fromPriceBrlCentavos)
                    : "—"}
                  {s.countries != null ? ` · ${s.countries} países` : ""}
                </p>
              </div>
            </button>
          ))}
        </div>

        <div className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Países {selected ? `· ${selected}` : ""}
          </h2>
          {!selected && (
            <p className="text-sm text-zinc-500">Escolha um serviço à esquerda.</p>
          )}
          {countries.map((c) => (
            <div
              key={c.iso}
              className="mf-panel flex items-center justify-between gap-3 px-4 py-3"
            >
              <div>
                <p className="text-sm font-medium text-white">
                  {c.name}{" "}
                  <span className="text-zinc-500">(+{c.callingCode})</span>
                </p>
                <p className="text-[11px] text-zinc-500">
                  estoque {c.stock.toLocaleString("pt-BR")}
                  {c.rank ? ` · ${c.rank}` : ""}
                </p>
              </div>
              <div className="text-right">
                <p className="text-sm font-semibold text-white">
                  {formatBRL(c.priceBrlCentavos)}
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => rent(c)}
                  className="mt-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-black disabled:opacity-50"
                >
                  Alugar
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div>
        <h2 className="mb-3 text-sm font-semibold text-zinc-300">Números ativos</h2>
        <div className="space-y-2">
          {orders.length === 0 && (
            <p className="text-sm text-zinc-500">Nenhum número ainda.</p>
          )}
          {orders.map((o) => {
            const payload = o.payload;
            const list = Array.isArray(payload) ? payload : [payload];
            return (
              <div key={o.id} className="mf-panel px-4 py-3">
                <div className="mb-1 flex justify-between">
                  <p className="text-sm text-white">{o.title}</p>
                  <p className="text-sm">{formatBRL(o.priceBrl)}</p>
                </div>
                {list.map((p, i) => (
                  <div
                    key={i}
                    className="flex flex-wrap items-center gap-2 text-xs text-emerald-200"
                  >
                    <span className="font-mono">{p?.phone || "—"}</span>
                    {p?.phone && <CopyButton value={p.phone} />}
                    {p?.code && (
                      <span className="rounded bg-emerald-500/20 px-2 py-0.5 font-mono text-emerald-200">
                        OTP {p.code}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
