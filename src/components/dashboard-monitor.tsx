"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { formatBRL } from "@/lib/format";
import { featuredRank } from "@/lib/featured-services";
import { OpenBalanceButton } from "@/components/open-balance-button";
import { OrderMonitor, type MonitorOrder } from "@/components/order-monitor";
import type { PickerWarehouse } from "@/components/warehouse-picker";
import { warehouseLabel, warehousePrice, type SelectableWarehouse } from "@/lib/warehouses";

type Offer = { priceBrlCentavos: number; stock: number; available: boolean };
type CatalogService = {
  code: string;
  name: string;
  gmail: Offer;
  icloud: Offer | null;
  warehouses: PickerWarehouse[];
};

const DOMAIN = "gmail.com";

export function DashboardMonitor({ balance }: { balance: number }) {
  const router = useRouter();
  const [order, setOrder] = useState<MonitorOrder | null>(null);
  const [services, setServices] = useState<CatalogService[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => {
    fetch("/api/orders")
      .then((r) => r.json())
      .then((d) => setOrder(d.orders?.[0] ?? null))
      .catch(() => {});
    fetch("/api/services")
      .then((r) => r.json())
      .then((d) =>
        setServices(
          [...(d.services || [])].sort(
            (a: CatalogService, b: CatalogService) => featuredRank(a.name) - featuredRank(b.name)
          )
        )
      )
      .catch(() => {});
  }, []);

  const service = services.find((s) => s.code === "ig") || services[0] || null;
  const offer = service?.gmail ?? null;
  const warehouse: SelectableWarehouse = 99;
  const price =
    (service && warehousePrice(service.warehouses, DOMAIN, warehouse)) ?? offer?.priceBrlCentavos ?? 0;
  const missing = Math.max(0, price - balance);

  async function buy() {
    if (!service || !offer) return;
    setBusy(true);
    setErr("");
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ service: service.code, domain: DOMAIN, quantity: 1, warehouse }),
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
          <Row label="Produto" value={service ? `Gmail OTP — ${service.name}` : "Carregando…"} />
          <Row label="Armazém" value={warehouseLabel(warehouse)} />
          <Row label="Seu saldo" value={formatBRL(balance)} muted />
        </dl>

        <div className="mt-4 flex items-end justify-between">
          <span className="text-sm text-zinc-400">Total</span>
          <span className="font-mono text-3xl font-bold tracking-tight text-white">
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
