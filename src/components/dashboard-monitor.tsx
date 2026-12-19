"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { formatBRL } from "@/lib/format";
import { featuredRank } from "@/lib/featured-services";
import { ServiceIcon } from "@/lib/service-icons";
import { GmailLogo } from "@/components/gmail-logo";
import { OpenBalanceButton } from "@/components/open-balance-button";
import { OrderMonitor, type MonitorOrder } from "@/components/order-monitor";
import type { PickerWarehouse } from "@/components/warehouse-picker";
import { warehousePrice, type SelectableWarehouse } from "@/lib/warehouses";

type Offer = { priceBrlCentavos: number; stock: number; available: boolean };
type CatalogService = {
  code: string;
  name: string;
  gmail: Offer;
  icloud: Offer | null;
  warehouses: PickerWarehouse[];
};

const DOMAIN = "gmail.com";
const WAREHOUSE: SelectableWarehouse = 99;

export function DashboardMonitor({ balance }: { balance: number }) {
  const router = useRouter();
  const [order, setOrder] = useState<MonitorOrder | null>(null);
  const [services, setServices] = useState<CatalogService[]>([]);
  const [code, setCode] = useState("ig");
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

  const available = services.filter((s) => s.gmail?.available);
  const service =
    services.find((s) => s.code === code) || available.find((s) => s.code === "ig") || available[0] || services[0] || null;
  const offer = service?.gmail ?? null;
  const price =
    (service && warehousePrice(service.warehouses, DOMAIN, WAREHOUSE)) ?? offer?.priceBrlCentavos ?? 0;
  const missing = Math.max(0, price - balance);

  async function buy() {
    if (!service || !offer) return;
    setBusy(true);
    setErr("");
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ service: service.code, domain: DOMAIN, quantity: 1, warehouse: WAREHOUSE }),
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
    <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
      <section className="mf-panel flex flex-col p-4 sm:p-5">
        <h2 className="text-base font-semibold text-white">Resumo do Pedido / Novo Pedido</h2>

        <p className="mt-4 text-sm text-zinc-400">Select Serviço</p>
        <ServiceSelect
          services={available.length ? available : services}
          selected={service}
          onSelect={setCode}
        />

        <p className="mt-3 text-sm text-zinc-400">Fornecedor: otpgmail.com (G-mail Real / Premium)</p>

        <p className="mt-4 text-sm text-zinc-400">Armazém</p>
        <p className="mt-1 text-sm text-white">Automático • Entrega Instantânea</p>

        <div className="mt-4 flex items-center justify-between border-t border-white/[0.08] pt-4">
          <span className="text-sm text-zinc-300">Total</span>
          <span className="text-2xl font-bold tracking-tight text-white">{formatBRL(price)}</span>
        </div>

        {offer && missing > 0 && (
          <p className="mt-2 text-xs text-zinc-500">
            Faltam {formatBRL(missing)} para esta compra. Adicione saldo via PIX.
          </p>
        )}
        {offer && !offer.available && (
          <p className="mt-2 text-xs text-red-300">Sem estoque agora para este serviço.</p>
        )}
        {err && <p className="mt-2 text-xs text-red-300">{err}</p>}

        <div className="mt-4 flex flex-col gap-2.5">
          {offer && missing > 0 ? (
            <OpenBalanceButton className="mf-btn mf-btn-primary h-11 w-full rounded-xl text-sm">
              <BoltIcon /> Saldo insuficiente →
            </OpenBalanceButton>
          ) : (
            <button
              type="button"
              onClick={buy}
              disabled={busy || !offer || !offer.available}
              className="mf-btn mf-btn-primary h-11 w-full rounded-xl text-sm"
            >
              <BoltIcon /> {busy ? "Comprando…" : `Comprar por ${formatBRL(price)} →`}
            </button>
          )}
          <OpenBalanceButton className="mf-btn mf-btn-secondary h-10 w-full rounded-xl text-sm">
            <CardIcon /> Adicionar saldo via PIX
          </OpenBalanceButton>
        </div>
      </section>

      <OrderMonitor order={order} onUpdate={setOrder} />
    </div>
  );
}

function ServiceSelect({
  services,
  selected,
  onSelect,
}: {
  services: CatalogService[];
  selected: CatalogService | null;
  onSelect: (code: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  return (
    <div ref={ref} className="relative mt-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex h-11 w-full items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 text-left text-sm text-white transition hover:border-white/20"
        aria-expanded={open}
      >
        {selected ? (
          <ServiceIcon code={selected.code} name={selected.name} size={14} className="h-5 w-5 rounded-md" />
        ) : (
          <span className="h-5 w-5 rounded-md bg-white/10" />
        )}
        <span className="min-w-0 flex-1 truncate font-medium">
          {selected ? `Gmail OTP — ${selected.name}` : "Carregando…"}
        </span>
        <span className="flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.05] px-1.5 py-0.5 text-[11px] text-zinc-300">
          <GmailLogo className="h-3 w-3" /> Gmail
        </span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden className="text-zinc-500">
          <path d="m6 9 6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && services.length > 0 && (
        <ul className="absolute left-0 right-0 top-full z-30 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-white/10 bg-[#0c0c0e]/95 p-1 shadow-2xl backdrop-blur-xl">
          {services.map((s) => (
            <li key={s.code}>
              <button
                type="button"
                onClick={() => {
                  onSelect(s.code);
                  setOpen(false);
                }}
                className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition hover:bg-white/[0.06] ${
                  selected?.code === s.code ? "bg-white/[0.06] text-white" : "text-zinc-300"
                }`}
              >
                <ServiceIcon code={s.code} name={s.name} size={13} className="h-5 w-5 rounded-md" />
                <span className="flex-1 truncate">{s.name}</span>
                <span className="font-mono text-xs text-zinc-500">
                  {formatBRL(warehousePrice(s.warehouses, DOMAIN, WAREHOUSE) ?? s.gmail.priceBrlCentavos)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function BoltIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M13 3 5 13.5h6L10 21l8-10.5h-6L13 3Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
    </svg>
  );
}

function CardIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="3" y="5.5" width="18" height="13" rx="2" stroke="currentColor" strokeWidth="1.7" />
      <path d="M3 10h18" stroke="currentColor" strokeWidth="1.7" />
    </svg>
  );
}
