"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { formatBRL } from "@/lib/format";
import { ServiceIcon } from "@/lib/service-icons";
import { featuredRank } from "@/lib/featured-services";
import { Picker } from "@/components/picker";
import { WarehousePicker, type PickerWarehouse } from "@/components/warehouse-picker";
import { warehousePrice, warehouseStock, type SelectableWarehouse } from "@/lib/warehouses";

type Domain = "gmail.com" | "icloud.com";

type Offer = { priceBrlCentavos: number; stock: number; available: boolean };

type CatalogService = {
  code: string;
  name: string;
  gmail: Offer;
  icloud: Offer | null;
  warehouses: PickerWarehouse[];
};

const MAX_QTY = 20;

export default function AlugarCaixaPage() {
  const [services, setServices] = useState<CatalogService[]>([]);
  const [canIcloud, setCanIcloud] = useState(false);
  const [domain, setDomain] = useState<Domain>("gmail.com");
  const [code, setCode] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    fetch("/api/services")
      .then((r) => r.json())
      .then((d) => {
        setCanIcloud(Boolean(d.canIcloud));
        setServices(
          [...(d.services || [])].sort(
            (a: CatalogService, b: CatalogService) => featuredRank(a.name) - featuredRank(b.name)
          )
        );
      });
  }, []);

  const available = services.filter((s) => (domain === "icloud.com" ? s.icloud : s.gmail));
  const service = available.find((s) => s.code === code) ||
    available.find((s) => s.code === "ig") ||
    available[0] ||
    null;
  const offer = service ? (domain === "icloud.com" ? service.icloud : service.gmail) : null;
  const [pickedWh, setPickedWh] = useState<SelectableWarehouse>(99);
  const whStock = service ? warehouseStock(service.warehouses, domain, pickedWh) : null;
  const warehouse: SelectableWarehouse = whStock && whStock > 0 ? pickedWh : 99;
  const unitPrice =
    (service && warehousePrice(service.warehouses, domain, warehouse)) ?? offer?.priceBrlCentavos ?? 0;
  const total = offer ? unitPrice * quantity : 0;

  async function rent() {
    if (!service || !offer) return;
    setBusy(true);
    setErr("");
    setMsg("");
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ service: service.code, domain, quantity, warehouse }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErr(data.error || "Falha no aluguel");
        return;
      }
      const n = data.orders?.length || 0;
      setMsg(n === 1 ? "Caixa alugada!" : `${n} caixas alugadas!`);
    } catch {
      setErr("Erro de conexão");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="w-full space-y-5">
      <div className="animate-fade-up">
        <h1
          className="text-3xl font-semibold tracking-tight"
          style={{ fontFamily: "var(--font-syne), sans-serif" }}
        >
          Alugar caixa
        </h1>
        <p className="mt-1 text-sm text-zinc-400">
          {canIcloud ? "Gmail ou iCloud" : "Gmail"} — escolha um serviço e receba seu código em segundos.
        </p>
      </div>

      <div className="max-w-md">
        <aside className="mf-panel space-y-4 p-4">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
            <MailIcon /> Detalhes do aluguel
          </h2>

          {canIcloud && (
          <div>
            <p className="mb-1.5 text-xs font-medium text-zinc-400">Tipo de caixa</p>
            <div className="grid grid-cols-2 gap-1 rounded-lg border border-white/10 bg-white/[0.03] p-1">
              {(["gmail.com", "icloud.com"] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => {
                    setDomain(d);
                    if (d === "icloud.com" && service && !service.icloud) setCode("");
                  }}
                  className={`rounded-md py-2 text-sm transition ${
                    domain === d
                      ? "border border-emerald-400/40 bg-emerald-500/10 font-semibold text-emerald-300"
                      : "border border-transparent text-zinc-400 hover:text-white"
                  }`}
                >
                  @{d}
                </button>
              ))}
            </div>
          </div>
          )}

          <div style={{ zIndex: 30 }}>
            <p className="mb-1.5 text-xs font-medium text-zinc-400">Serviço</p>
            <Picker
              value={service?.code ?? ""}
              placeholder="Buscar serviços..."
              searchPlaceholder="Instagram, Discord, Claude…"
              items={available.map((s) => {
                const o = domain === "icloud.com" ? s.icloud! : s.gmail;
                return {
                  id: s.code,
                  search: `${s.name} ${s.code}`,
                  render: (
                    <span className="flex w-full items-center gap-2">
                      <ServiceIcon code={s.code} name={s.name} size={11} className="h-5 w-5 rounded-md" />
                      <span className="min-w-0 flex-1 truncate">{s.name}</span>
                      <span className={`shrink-0 text-[11px] ${o.available ? "text-zinc-500" : "text-red-300"}`}>
                        {o.available ? o.stock.toLocaleString("pt-BR") : "sem estoque"}
                      </span>
                      <span className="shrink-0 text-[11px] font-semibold text-violet-300">
                        {formatBRL(o.priceBrlCentavos)}
                      </span>
                    </span>
                  ),
                };
              })}
              onChange={setCode}
            />
          </div>

          <WarehousePicker
            warehouses={service ? service.warehouses : null}
            domain={domain}
            value={warehouse}
            onChange={setPickedWh}
          />

          <div>
            <p className="mb-1.5 text-xs font-medium text-zinc-400">Quantidade</p>
            <div className="flex h-10 overflow-hidden rounded-lg border border-white/10 bg-white/[0.03]">
              <input
                type="number"
                min={1}
                max={MAX_QTY}
                value={quantity}
                onChange={(e) => setQuantity(Math.min(MAX_QTY, Math.max(1, Math.floor(Number(e.target.value) || 1))))}
                className="min-w-0 flex-1 bg-transparent px-3 text-sm text-white outline-none"
              />
              <span className="flex items-center border-l border-white/10 px-3 text-xs text-zinc-400">
                {quantity === 1 ? "caixa" : "caixas"}
              </span>
            </div>
          </div>

          {offer && (
            <div className="flex items-center justify-between border-t border-white/[0.06] pt-3 text-sm">
              <span className="text-zinc-400">Total</span>
              <span className="font-semibold text-white">{formatBRL(total)}</span>
            </div>
          )}

          <button
            type="button"
            disabled={busy || !offer || !offer.available}
            onClick={rent}
            className="mf-btn mf-btn-primary h-11 w-full rounded-xl text-sm"
          >
            {busy ? "Alugando…" : offer && !offer.available ? "Sem estoque" : "⚡ Alugar agora"}
          </button>
          {msg && (
            <p className="text-xs text-emerald-300">
              {msg}{" "}
              <Link href="/app" className="font-semibold underline underline-offset-2">
                Ver código no painel →
              </Link>
            </p>
          )}
          {err && <p className="text-xs text-red-300">{err}</p>}

          <p className="rounded-lg border border-violet-400/20 bg-violet-500/[0.07] px-3 py-2.5 text-xs leading-relaxed text-violet-200/90">
            Sem código em 25 minutos? Cancelamento automático com reembolso de 100%.
          </p>
        </aside>
      </div>
    </div>
  );
}

function MailIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className="text-violet-300" aria-hidden>
      <rect x="3" y="5" width="18" height="14" rx="2" stroke="currentColor" strokeWidth="1.8" />
      <path d="m4 7 8 6 8-6" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}
