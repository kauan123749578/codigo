"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { formatBRL } from "@/lib/format";
import { ServiceIcon } from "@/lib/service-icons";
import { featuredRank } from "@/lib/featured-services";
import { IconCopyButton } from "@/components/icon-copy-button";
import { Picker } from "@/components/picker";
import type { MonitorOrder } from "@/components/order-monitor";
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

type Order = MonitorOrder;

const MAX_QTY = 20;

export default function AlugarCaixaPage() {
  const [services, setServices] = useState<CatalogService[]>([]);
  const [domain, setDomain] = useState<Domain>("gmail.com");
  const [code, setCode] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [orders, setOrders] = useState<Order[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const loadOrders = useCallback(
    () =>
      fetch("/api/orders")
        .then((r) => r.json())
        .then((d) => setOrders((d.orders || []).slice(0, 12))),
    []
  );

  useEffect(() => {
    fetch("/api/services")
      .then((r) => r.json())
      .then((d) =>
        setServices(
          [...(d.services || [])].sort(
            (a: CatalogService, b: CatalogService) => featuredRank(a.name) - featuredRank(b.name)
          )
        )
      );
    loadOrders();
  }, [loadOrders]);

  const hasWaiting = orders.some((o) => o.status === "waiting_code");
  useEffect(() => {
    if (!hasWaiting) return;
    const timer = setInterval(loadOrders, 5000);
    return () => clearInterval(timer);
  }, [hasWaiting, loadOrders]);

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
      const n = data.orders?.length || 0;      setMsg(n === 1 ? "Caixa alugada! O código aparece aqui quando chegar." : `${n} caixas alugadas!`);
      loadOrders();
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
          Gmail ou iCloud — escolha um serviço e receba seu código em segundos.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)] lg:items-start">
        <aside className="mf-panel space-y-4 p-4">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
            <MailIcon /> Detalhes do aluguel
          </h2>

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
          {msg && <p className="text-xs text-emerald-300">{msg}</p>}
          {err && <p className="text-xs text-red-300">{err}</p>}

          <p className="rounded-lg border border-violet-400/20 bg-violet-500/[0.07] px-3 py-2.5 text-xs leading-relaxed text-violet-200/90">
            Sem código em 25 minutos? Cancelamento automático com reembolso de 100%.
          </p>
        </aside>

        <section className="mf-panel overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3.5">
            <h2 className="text-sm font-semibold text-white">Pedidos recentes</h2>
            <Link href="/app/inbox" className="text-xs text-zinc-500 hover:text-white">
              Caixa de entrada →
            </Link>
          </div>
          {orders.length === 0 ? (
            <div className="px-4 pb-14 pt-8 text-center text-sm text-zinc-500">
              <InboxIcon />
              Nenhum pedido ainda. Escolha um serviço e clique em Alugar agora!
            </div>
          ) : (
            <ul className="divide-y divide-white/[0.05] border-t border-white/[0.06]">
              {orders.map((o) => {
                const last = o.otp[o.otp.length - 1];
                return (
                  <li key={o.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <ServiceIcon code={o.serviceCode} name={o.serviceName} size={14} className="h-8 w-8 rounded-lg" />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 text-sm text-white">
                        {o.serviceName}
                        <span
                          className={`rounded border px-1.5 py-px text-[10px] ${
                            o.domain === "icloud.com"
                              ? "border-violet-400/30 bg-violet-500/10 text-violet-300"
                              : "border-emerald-400/30 bg-emerald-500/10 text-emerald-300"
                          }`}
                        >
                          {o.domain === "icloud.com" ? "iCloud" : "Gmail"}
                        </span>
                      </p>
                      <div className="flex items-center gap-1">
                        <span className="truncate font-mono text-xs text-zinc-400">{o.email || "—"}</span>
                        {o.email && <IconCopyButton value={o.email} title="Copiar e-mail" />}
                      </div>
                    </div>
                    {last ? (
                      <div className="flex items-center gap-1">
                        <span className="rounded-md border border-violet-400/25 bg-violet-500/10 px-2 py-1 font-mono text-sm text-violet-200">
                          {last.code}
                        </span>
                        <IconCopyButton value={last.code} title="Copiar código" />
                      </div>
                    ) : o.status === "waiting_code" ? (
                      <span className="inline-flex items-center gap-1.5 text-xs text-zinc-500">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-400" /> Aguardando código
                      </span>
                    ) : (
                      <span className="text-xs text-zinc-500">{statusLabel(o.status)}</span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

function statusLabel(status: string) {
  const labels: Record<string, string> = {
    completed: "Concluído",
    cancelled: "Cancelado · reembolsado",
    expired: "Expirado · reembolsado",
  };
  return labels[status] || status;
}

function MailIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className="text-violet-300" aria-hidden>
      <rect x="3" y="5" width="18" height="14" rx="2" stroke="currentColor" strokeWidth="1.8" />
      <path d="m4 7 8 6 8-6" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function InboxIcon() {
  return (
    <svg width="44" height="44" viewBox="0 0 24 24" fill="none" className="mx-auto mb-2 text-zinc-700" aria-hidden>
      <path d="M4 13h4l2 3h4l2-3h4v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-5Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M4 13 6.5 5h11L20 13" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  );
}
