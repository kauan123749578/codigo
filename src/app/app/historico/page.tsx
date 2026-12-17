"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { formatBRL } from "@/lib/format";
import { ServiceIcon } from "@/lib/service-icons";

type HistoryItem = {
  id: string;
  kind: string;
  title: string;
  serviceCode: string;
  detail: string;
  status: string;
  quantity: number;
  priceBrl: number;
  createdAt: string;
  hasCode: boolean;
};

const KIND_LABEL: Record<string, string> = {
  otp: "OTP",
  lote: "Lote",
  mailshop: "Gmail",
  phone: "SMS",
  proxy: "Proxy",
};

export default function HistoricoPage() {
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");

  useEffect(() => {
    fetch("/api/history")
      .then((r) => r.json())
      .then((d) => setItems(d.items || []))
      .finally(() => setLoading(false));
  }, []);

  const visible = useMemo(() => {
    if (filter === "all") return items;
    return items.filter((item) => item.kind === filter);
  }, [items, filter]);

  const spent = visible.reduce((sum, item) => {
    if (item.status === "cancelled") return sum;
    return sum + item.priceBrl;
  }, 0);

  return (
    <div className="w-full space-y-5">
      <div className="animate-fade-up">
        <h1
          className="text-3xl font-semibold tracking-tight"
          style={{ fontFamily: "var(--font-syne), sans-serif" }}
        >
          Histórico
        </h1>
        <p className="mt-1 text-zinc-400">
          Tudo o que você já comprou, com valor e data.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {[
          ["all", "Tudo"],
          ["otp", "OTP"],
          ["lote", "Lote"],
          ["mailshop", "Gmail"],
          ["phone", "SMS"],
        ].map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setFilter(id)}
            className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
              filter === id
                ? "border-white/30 bg-white text-black"
                : "border-white/10 bg-white/[0.03] text-zinc-400 hover:text-white"
            }`}
          >
            {label}
          </button>
        ))}
        <span className="ml-auto text-xs text-zinc-500">
          {visible.length} compra{visible.length === 1 ? "" : "s"} · {formatBRL(spent)}
        </span>
      </div>

      {loading ? (
        <div className="text-zinc-500">Carregando...</div>
      ) : visible.length === 0 ? (
        <div className="mf-panel p-8 text-center text-zinc-500">
          Nenhuma compra neste filtro.{" "}
          <Link href="/app/comprar" className="text-white underline underline-offset-2">
            Comprar códigos
          </Link>
        </div>
      ) : (
        <div className="mf-panel overflow-hidden">
          <div className="hidden grid-cols-[1.4fr_0.7fr_0.7fr_0.6fr_0.8fr] gap-3 border-b border-white/[0.06] px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-500 md:grid">
            <span>Compra</span>
            <span>Tipo</span>
            <span>Status</span>
            <span>Valor</span>
            <span className="text-right">Data</span>
          </div>
          <div className="divide-y divide-white/[0.06]">
            {visible.map((item) => (
              <div
                key={`${item.kind}-${item.id}`}
                className="grid gap-2 px-4 py-3 md:grid-cols-[1.4fr_0.7fr_0.7fr_0.6fr_0.8fr] md:items-center md:gap-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <ServiceIcon
                    code={item.serviceCode}
                    name={item.title}
                    size={16}
                    className="h-9 w-9 rounded-xl"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-white">{item.title}</p>
                    <p className="truncate text-xs text-zinc-500">{item.detail}</p>
                  </div>
                </div>
                <p className="text-xs text-zinc-400">{KIND_LABEL[item.kind] || item.kind}</p>
                <p className="text-xs text-zinc-300">{statusLabel(item.status)}</p>
                <p className="text-sm font-semibold text-white">{formatBRL(item.priceBrl)}</p>
                <p className="text-xs text-zinc-500 md:text-right">
                  {new Date(item.createdAt).toLocaleString("pt-BR")}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function statusLabel(status: string) {
  const labels: Record<string, string> = {
    waiting_code: "Aguardando",
    waiting: "Aguardando",
    completed: "Recebido",
    cancelled: "Cancelado",
    expired: "Expirado",
    pending: "Pendente",
    paid: "Pago",
    done: "Concluído",
    failed: "Falhou",
  };
  return labels[status] || status;
}
