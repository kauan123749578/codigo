"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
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
  createdAt: string;
};

export default function InboxPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "waiting" | "received">("all");

  const load = useCallback(async () => {
    const res = await fetch("/api/orders");
    const data = await res.json();
    setOrders(data.orders || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // poll waiting
  useEffect(() => {
    const waiting = orders.filter((o) => o.status === "waiting_code" || (o as { acceptsMoreCodes?: boolean }).acceptsMoreCodes);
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

  const visible = useMemo(() => {
    return orders.filter((o) => {
      const hasCode = (o.otp?.length || 0) > 0;
      if (filter === "waiting") return o.status === "waiting_code" && !hasCode;
      if (filter === "received") return hasCode;
      return true;
    });
  }, [orders, filter]);

  return (
    <div className="w-full space-y-6">
      <div className="animate-fade-up">
        <h1
          className="text-3xl font-semibold tracking-tight"
          style={{ fontFamily: "var(--font-syne), sans-serif" }}
        >
          Caixa de entrada
        </h1>
        <p className="mt-1 text-[var(--text-secondary)]">
          Códigos OTP chegam aqui. Copie com um toque.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 animate-fade-up-delay">
        {(
          [
            ["all", "Todos"],
            ["waiting", "Aguardando"],
            ["received", "Recebidos"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            className={`rounded-lg px-3 py-2 text-sm ${
              filter === key
                ? "border border-[var(--border-selected)] bg-[var(--card-selected)]"
                : "border border-[var(--border)] text-[var(--text-secondary)]"
            }`}
            onClick={() => setFilter(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="text-[var(--text-muted)]">Carregando inbox...</div>
      ) : visible.length === 0 ? (
        <div className="mf-panel flex flex-col items-center px-6 py-16 text-center animate-fade-up-delay">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--card-selected)]">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
              <path
                d="M4 13h4l2 3h4l2-3h4v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-5Z"
                stroke="#a1a1aa"
                strokeWidth="1.6"
              />
              <path d="M4 13 6.5 5h11L20 13" stroke="#a1a1aa" strokeWidth="1.6" />
            </svg>
          </div>
          <div className="font-medium">Inbox vazia</div>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Compre um código e ele aparece aqui automaticamente
          </p>
          <Link href="/app/comprar" className="mf-btn mf-btn-primary mt-5">
            Comprar códigos
          </Link>
        </div>
      ) : (
        <div className="space-y-3 animate-fade-up-delay-2">
          {visible.map((order) => {
            const latest = order.otp?.[order.otp.length - 1];
            const hasCode = Boolean(latest);
            return (
              <article
                key={order.id}
                className={`mf-panel p-4 md:p-5 ${hasCode ? "mf-panel-selected" : ""}`}
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    <ServiceIcon code={order.serviceCode} name={order.serviceName} />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{order.serviceName}</span>
                        <span className="rounded-md border border-[var(--border)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
                          @{order.domain}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <code className="truncate text-sm text-[var(--text-secondary)]">
                          {order.email || "Atribuindo e-mail..."}
                        </code>
                        {order.email && <CopyButton value={order.email} label="Copiar e-mail" />}
                      </div>
                    </div>
                  </div>

                  <div className="text-xs text-[var(--text-muted)] sm:text-right">
                    {new Date(order.createdAt).toLocaleString("pt-BR")}
                  </div>
                </div>

                {hasCode ? (
                  <div className="mt-4 rounded-xl border border-[var(--border-selected)] bg-[var(--bg)] px-4 py-4">
                    <div className="text-xs text-[var(--text-muted)]">Código recebido</div>
                    <div className="mt-2 flex flex-wrap items-center gap-3">
                      <span
                        className="text-3xl font-semibold tracking-[0.18em] md:text-4xl"
                        style={{ fontFamily: "var(--font-syne), sans-serif" }}
                      >
                        {latest!.code}
                      </span>
                      <CopyButton value={latest!.code} label="Copiar código" />
                    </div>
                    {order.otp.length > 1 && (
                      <div className="mt-3 space-y-1 border-t border-[var(--border)] pt-3">
                        <div className="text-xs text-[var(--text-muted)]">Histórico</div>
                        {order.otp
                          .slice()
                          .reverse()
                          .map((item, i) => (
                            <div
                              key={`${item.code}-${i}`}
                              className="flex items-center justify-between gap-2 text-sm"
                            >
                              <code className="tracking-widest">{item.code}</code>
                              <CopyButton value={item.code} />
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="mt-4 flex items-center gap-2 text-sm text-[var(--text-secondary)]">
                    <span className="pulse-dot h-2 w-2 rounded-full bg-white" />
                    Aguardando código chegar...
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
