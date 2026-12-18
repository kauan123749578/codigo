"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { formatBRL } from "@/lib/format";
import { ServiceIcon } from "@/lib/service-icons";
import { featuredRank } from "@/lib/featured-services";
import { Picker } from "@/components/picker";
import { OpenBalanceButton } from "@/components/open-balance-button";
import { OrderMonitor, type MonitorOrder } from "@/components/order-monitor";
import { WarehousePicker, type PickerWarehouse } from "@/components/warehouse-picker";
import {
  warehouseLabel,
  warehousePrice,
  warehouseStock,
  type SelectableWarehouse,
} from "@/lib/warehouses";

type Domain = "gmail.com" | "icloud.com";
type Offer = { priceBrlCentavos: number; stock: number; available: boolean };
type CatalogService = {
  code: string;
  name: string;
  gmail: Offer;
  icloud: Offer | null;
  warehouses: PickerWarehouse[];
};

export function DashboardMonitor({ balance }: { balance: number }) {
  const router = useRouter();
  const [order, setOrder] = useState<MonitorOrder | null>(null);
  const [services, setServices] = useState<CatalogService[]>([]);
  const [domain, setDomain] = useState<Domain>("gmail.com");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [pickedWh, setPickedWh] = useState<SelectableWarehouse>(99);

  useEffect(() => {
    fetch("/api/orders")
      .then((r) => r.json())
      .then((d) => setOrder(d.orders?.[0] ?? null))
      .catch(() => {});
    fetch("/api/services")
      .then((r) => r.json())
      .then((d) => {
        const list = [...(d.services || [])].sort(
          (a: CatalogService, b: CatalogService) => featuredRank(a.name) - featuredRank(b.name)
        );
        setServices(list);
        setCode((c) => c || list.find((s) => s.code === "ig")?.code || list[0]?.code || "");
      })
      .catch(() => {});
  }, []);

  const available = services.filter((s) => (domain === "icloud.com" ? s.icloud : s.gmail));
  const service = available.find((s) => s.code === code) ||
    available.find((s) => s.code === "ig") ||
    available[0] ||
    null;
  const offer = service ? (domain === "icloud.com" ? service.icloud : service.gmail) : null;
  const label = domain === "icloud.com" ? "iCloud" : "Gmail";
  const whStock = service ? warehouseStock(service.warehouses, domain, pickedWh) : null;
  const warehouse: SelectableWarehouse = whStock && whStock > 0 ? pickedWh : 99;
  const price =
    (service && warehousePrice(service.warehouses, domain, warehouse)) ?? offer?.priceBrlCentavos ?? 0;
  const missing = Math.max(0, price - balance);

  async function buy() {
    if (!service || !offer) return;
    setBusy(true);
    setErr("");
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ service: service.code, domain, quantity: 1, warehouse }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErr(data.error || "Falha na compra");
        return;
      }
      const created = data.orders?.[0];
      if (created) setOrder({ ...created, otp: created.otp ?? JSON.parse(created.otpJson || "[]") });
      router.refresh();
    } catch {
      setErr("Erro de conexão");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="mf-panel flex flex-col gap-4 p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <h2
              className="text-lg font-semibold text-white"
              style={{ fontFamily: "var(--font-syne), sans-serif" }}
            >
              Comprar código
            </h2>
            <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-500">
              Novo pedido
            </span>
          </div>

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
              placeholder="Escolha o serviço"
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

          <p className="mt-auto rounded-lg border border-violet-400/20 bg-violet-500/[0.07] px-3 py-2.5 text-xs leading-relaxed text-violet-200/90">
            Você recebe um e-mail na hora. Use no app e o código aparece no monitor abaixo. Sem
            código em 25 minutos, o valor volta para o seu saldo.
          </p>
        </section>

        <section className="mf-panel flex flex-col p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <h2
              className="text-lg font-semibold text-white"
              style={{ fontFamily: "var(--font-syne), sans-serif" }}
            >
              Resumo
            </h2>
            <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-500">
              Checkout
            </span>
          </div>

          <dl className="mt-3 divide-y divide-white/[0.06] text-sm">
            <Row label="Produto" value={service ? `${label} OTP — ${service.name}` : "Escolha um serviço"} />
            <Row label="Armazém" value={warehouseLabel(warehouse)} />
            <Row label="Seu saldo" value={formatBRL(balance)} muted />
          </dl>

          <div className="mt-4 flex items-end justify-between">
            <span className="text-sm text-zinc-400">Total</span>
            <span
              className="font-mono text-3xl font-bold tracking-tight text-white"
            >
              {formatBRL(price)}
            </span>
          </div>

          {offer && missing > 0 && (
            <p className="mt-3 text-xs text-zinc-500">
              Faltam {formatBRL(missing)} para esta compra. Adicione saldo via PIX.
            </p>
          )}
          {offer && !offer.available && (
            <p className="mt-3 text-xs text-red-300">Sem estoque agora para este serviço.</p>
          )}
          {err && <p className="mt-3 text-xs text-red-300">{err}</p>}

          <div className="mt-4 flex flex-col gap-2">
            {offer && missing > 0 ? (
              <OpenBalanceButton className="mf-btn mf-btn-primary h-12 w-full rounded-xl text-sm">
                Saldo insuficiente →
              </OpenBalanceButton>
            ) : (
              <button
                type="button"
                onClick={buy}
                disabled={busy || !offer || !offer.available}
                className="mf-btn mf-btn-primary h-12 w-full rounded-xl text-sm"
              >
                {busy ? "Comprando…" : `Comprar por ${formatBRL(price)} →`}
              </button>
            )}
            <OpenBalanceButton className="mf-btn mf-btn-secondary h-10 w-full rounded-xl text-sm">
              Adicionar saldo via PIX
            </OpenBalanceButton>
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-white/[0.06] pt-3 font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-600">
            <span>Pagamento com saldo</span>
            <span>PIX instantâneo</span>
          </div>
        </section>
      </div>

      <OrderMonitor order={order} onUpdate={setOrder} />
    </>
  );
}

function Row({ label, value, muted = false }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <dt className={muted ? "text-zinc-500" : "text-zinc-400"}>{label}</dt>
      <dd className={`truncate text-right ${muted ? "font-mono text-zinc-400" : "font-semibold text-white"}`}>
        {value}
      </dd>
    </div>
  );
}
