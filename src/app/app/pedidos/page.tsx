"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { formatBRL } from "@/lib/format";
import { ServiceIcon } from "@/lib/service-icons";
import { CopyButton } from "@/components/copy-button";

type Otp = { code: string; receivedAt: number };
type Order = {
  id: string;
  serviceName: string;
  serviceCode: string;
  domain: string;
  email: string | null;
  status: string;
  otp: Otp[];
  priceBrl: number;
  createdAt: string;
  rentExpiresAt: string | null;
  acceptsMoreCodes: boolean;
  blockReason: string | null;
};

export default function PedidosPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/orders");
    const data = await res.json();
    setOrders(data.orders || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const waiting = orders.filter((o) => o.status === "waiting_code" || o.acceptsMoreCodes);
    if (waiting.length === 0) return;

    const timer = setInterval(async () => {
      for (const order of waiting) {
        try {
          const res = await fetch(`/api/orders/${order.id}`);
          const data = await res.json();
          if (data.order) {
            setOrders((prev) =>
              prev.map((o) => (o.id === order.id ? data.order : o))
            );
          }
        } catch {
          // ignore
        }
      }
    }, 4000);

    return () => clearInterval(timer);
  }, [orders]);

  async function nextCode(id: string) {
    setBusyId(id);
    setError("");
    const res = await fetch(`/api/orders/${id}/next-code`, { method: "POST" });
    const data = await res.json().catch(() => ({}));
    setBusyId(null);
    if (!res.ok) {
      setError(data.error || "Não foi possível pedir outro código");
      return;
    }
    if (data.order) setOrders((prev) => prev.map((o) => (o.id === id ? data.order : o)));
  }

  async function cancel(id: string) {
    setBusyId(id);
    setError("");
    const res = await fetch(`/api/orders/${id}/cancel`, { method: "POST" });
    const data = await res.json();
    setBusyId(null);
    if (!res.ok) {
      setError(data.error || "Não foi possível cancelar");
      return;
    }
    setOrders((prev) => prev.map((o) => (o.id === id ? data.order : o)));
  }

  return (
    <div className="w-full space-y-6">
      <div className="animate-fade-up">
        <h1
          className="text-3xl font-semibold tracking-tight"
          style={{ fontFamily: "var(--font-syne), sans-serif" }}
        >
          Meus pedidos
        </h1>
        <p className="mt-1 text-[var(--text-secondary)]">
          Histórico completo. Códigos também aparecem na{" "}
          <Link href="/app/inbox" className="underline underline-offset-2">
            caixa de entrada
          </Link>
          .
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-[rgba(239,68,68,0.35)] bg-[rgba(239,68,68,0.08)] px-4 py-3 text-sm text-[var(--danger)]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="text-[var(--text-muted)]">Carregando...</div>
      ) : orders.length === 0 ? (
        <div className="mf-panel p-8 text-center text-[var(--text-muted)]">
          Nenhum pedido ainda.{" "}
          <Link href="/app/comprar" className="text-white underline underline-offset-2">
            Comprar códigos
          </Link>
        </div>
      ) : (
        <div className="space-y-3 animate-fade-up-delay">
          {orders.map((order) => {
            const latest = order.otp?.[order.otp.length - 1];
            return (
              <div key={order.id} className="mf-panel p-4 md:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <ServiceIcon code={order.serviceCode} name={order.serviceName} />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{order.serviceName}</span>
                        <StatusBadge status={order.status} />
                        {order.acceptsMoreCodes && (
                          <span className="rounded-md border border-violet-400/40 bg-violet-500/10 px-2 py-0.5 text-[11px] font-semibold text-violet-300">
                            Recebendo códigos
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-sm text-[var(--text-muted)]">
                        @{order.domain} · {formatBRL(order.priceBrl)}
                      </div>
                    </div>
                  </div>
                  <div className="text-xs text-[var(--text-muted)]">
                    {new Date(order.createdAt).toLocaleString("pt-BR")}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <code className="rounded-lg bg-[var(--bg)] px-3 py-2 text-sm">
                    {order.email || "Atribuindo e-mail..."}
                  </code>
                  {order.email && <CopyButton value={order.email} label="Copiar e-mail" />}
                </div>

                {latest ? (
                  <div className="mt-4 rounded-xl border border-[var(--border-selected)] bg-[var(--bg)] px-4 py-3">
                    <div className="text-xs text-[var(--text-muted)]">
                      Último código · {order.otp.length} {order.otp.length === 1 ? "código recebido" : "códigos recebidos"}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-3">
                      <span
                        className="text-3xl font-semibold tracking-[0.18em]"
                        style={{ fontFamily: "var(--font-syne), sans-serif" }}
                      >
                        {latest.code}
                      </span>
                      <CopyButton value={latest.code} label="Copiar código" />
                    </div>
                    {order.otp.length > 1 && (
                      <div className="mt-3 flex flex-wrap gap-1.5 border-t border-white/[0.06] pt-3">
                        {[...order.otp].reverse().slice(1).map((c, i) => (
                          <span
                            key={`${c.code}-${c.receivedAt}-${i}`}
                            title={c.receivedAt ? new Date(c.receivedAt * 1000).toLocaleString("pt-BR") : undefined}
                            className="rounded-md border border-white/10 bg-white/[0.03] px-2 py-0.5 font-mono text-xs text-zinc-400"
                          >
                            {c.code}
                          </span>
                        ))}
                      </div>
                    )}
                    {order.acceptsMoreCodes ? (
                      <div className="mt-3 flex flex-wrap items-center gap-3">
                        <span className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                          <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-violet-400" />
                          Novos códigos chegam aqui sozinhos
                          {order.rentExpiresAt ? ` até ${new Date(order.rentExpiresAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}` : ""}
                        </span>
                        <button
                          type="button"
                          className="mf-btn mf-btn-secondary h-8 rounded-lg px-3 text-xs"
                          disabled={busyId === order.id}
                          onClick={() => nextCode(order.id)}
                        >
                          {busyId === order.id ? "Pedindo…" : "Receber outro código"}
                        </button>
                      </div>
                    ) : order.blockReason ? (
                      <p className="mt-3 text-xs text-[var(--text-muted)]">{order.blockReason}</p>
                    ) : null}
                  </div>
                ) : order.status === "waiting_code" ? (
                  <div className="mt-4 flex items-center gap-2 text-sm text-[var(--text-secondary)]">
                    <span className="pulse-dot h-2 w-2 rounded-full bg-white" />
                    Aguardando código...
                  </div>
                ) : null}

                {order.status === "waiting_code" &&
                  (!order.otp || order.otp.length === 0) && (
                    <button
                      className="mf-btn mf-btn-secondary mt-4 text-sm text-[var(--danger)]"
                      disabled={busyId === order.id}
                      onClick={() => cancel(order.id)}
                    >
                      {busyId === order.id ? "Cancelando..." : "Cancelar e reembolsar"}
                    </button>
                  )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    waiting_code: "border-[var(--border)] text-[var(--warning)]",
    completed: "border-[var(--border)] text-[var(--success)]",
    cancelled: "border-[var(--border)] text-[var(--danger)]",
    expired: "border-[var(--border)] text-[var(--text-muted)]",
  };
  const labels: Record<string, string> = {
    waiting_code: "Aguardando",
    completed: "Recebido",
    cancelled: "Cancelado",
    expired: "Expirado",
  };
  return (
    <span
      className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
        map[status] || map.expired
      }`}
    >
      {labels[status] || status}
    </span>
  );
}
