"use client";

import { useEffect, useState } from "react";
import { formatBRL } from "@/lib/format";
import { ServiceIcon } from "@/lib/service-icons";

export type MonitorOrder = {
  id: string;
  serviceCode: string;
  serviceName: string;
  domain: string;
  email: string | null;
  status: string;
  priceBrl: number;
  createdAt: string;
  codeDeadlineAt?: string | null;
  otp: Array<{ code: string; receivedAt: number }>;
};

const POLL_MS = 2000;

export function OrderMonitor({
  order,
  onUpdate,
}: {
  order: MonitorOrder | null;
  onUpdate: (order: MonitorOrder) => void;
}) {
  const [auto, setAuto] = useState(true);
  const [checking, setChecking] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [err, setErr] = useState("");
  const [now, setNow] = useState(() => Date.now());

  const waiting = order?.status === "waiting_code";
  const orderId = order?.id;

  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [waiting]);

  async function check(id: string) {
    const res = await fetch(`/api/orders/${id}`);
    if (!res.ok) return;
    const data = await res.json();
    if (data.order) onUpdate(data.order);
  }

  useEffect(() => {
    if (!auto || !waiting || !orderId) return;
    const timer = setInterval(() => check(orderId), POLL_MS);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, waiting, orderId]);

  async function checkNow() {
    if (!order) return;
    setChecking(true);
    setErr("");
    try {
      await check(order.id);
    } catch {
      setErr("Erro de conexão");
    } finally {
      setChecking(false);
    }
  }

  async function cancel() {
    if (!order) return;
    setCancelling(true);
    setErr("");
    try {
      const res = await fetch(`/api/orders/${order.id}/cancel`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) setErr(data.error || "Falha ao cancelar");
      else if (data.order) onUpdate(data.order);
    } catch {
      setErr("Erro de conexão");
    } finally {
      setCancelling(false);
    }
  }

  const codes = order ? [...order.otp].reverse() : [];
  const latest = codes[0]?.code || null;
  const deadline = order?.codeDeadlineAt ? new Date(order.codeDeadlineAt).getTime() : null;
  const remaining = waiting && deadline ? Math.max(0, deadline - now) : null;
  const active = !!order && order.status !== "cancelled" && order.status !== "expired";

  return (
    <>
      <section className="mf-panel flex flex-col p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-white">Pedido Ativo</h2>
          {order && (
            <div className="flex flex-wrap justify-end gap-1.5">
              {active && (
                <Badge tone="emerald" dot>
                  Ativo
                </Badge>
              )}
              <Badge tone={statusInfo(order).tone}>{statusInfo(order).label}</Badge>
            </div>
          )}
        </div>

        {!order ? (
          <div className="mt-4 flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-white/10 px-4 py-10 text-center">
            <span className="text-2xl text-zinc-500" aria-hidden>✉</span>
            <p className="mt-2 text-sm font-semibold text-white">Nenhuma caixa ativa</p>
            <p className="mt-1 max-w-xs text-xs leading-relaxed text-zinc-500">
              Compre um Gmail para começar. O pedido mais recente fica fixado aqui.
            </p>
          </div>
        ) : (
          <div className="mt-4 flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <ServiceIcon code={order.serviceCode} name={order.serviceName} size={22} className="h-10 w-10 rounded-xl" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white">
                  {order.domain === "icloud.com" ? "iCloud Real" : "Gmail Real"}
                </p>
                <p className="truncate text-xs text-zinc-500">({order.serviceName} OTP)</p>
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-black/30 px-3 py-2.5">
              <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-zinc-500">E-mail display</p>
              <div className="mt-1 flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate font-mono text-[13px] text-white">
                  {order.email || "Gerando e-mail…"}
                </span>
                {order.email && <CopyButton value={order.email} label="Copiar" />}
              </div>
            </div>

            <dl className="text-sm">
              <Row label="Pedido" value={order.id.slice(-10)} />
              <Row
                label="Criado"
                value={new Date(order.createdAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
              />
              <Row label="Preço" value={formatBRL(order.priceBrl)} />
              {remaining !== null && <Row label="Prazo do código" value={formatClock(remaining)} />}
            </dl>

            {waiting && order.otp.length === 0 && (
              <button
                type="button"
                onClick={cancel}
                disabled={cancelling}
                className="mf-btn mf-btn-secondary h-10 w-full rounded-xl text-sm"
              >
                {cancelling ? "Cancelando…" : "Cancelar e reembolsar"}
              </button>
            )}
          </div>
        )}
      </section>

      <section className="mf-panel flex flex-col p-4 sm:p-5 lg:col-span-2 xl:col-span-1">
        <h2 className="text-base font-semibold text-white">Monitor de OTP em Tempo Real</h2>

        <p className="mt-4 text-[11px] font-medium uppercase tracking-[0.1em] text-zinc-400">
          Código de verificação recebido
        </p>
        <div
          className={`mt-2 flex items-center gap-3 rounded-xl border px-4 py-4 transition ${
            latest
              ? "border-violet-400/60 bg-black/40 shadow-[0_0_24px_rgba(139,92,246,0.25),inset_0_0_18px_rgba(139,92,246,0.08)]"
              : "border-white/10 bg-black/30"
          }`}
        >
          <span
            className={`min-w-0 flex-1 truncate font-mono text-3xl font-bold tracking-[0.25em] ${
              latest ? "text-white" : "text-zinc-600"
            }`}
          >
            {latest || "––––––"}
          </span>
          <CopyButton value={latest} label="Copiar Código" primary />
        </div>
        <p className="mt-2 text-xs text-zinc-500">
          {!order
            ? "Compre um Gmail para começar a monitorar os códigos."
            : latest
              ? "Código recebido. Pode copiar e colar no app."
              : waiting
                ? "Aguardando o e-mail com o código chegar na caixa…"
                : "Este pedido não está mais aguardando código."}
        </p>

        <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/[0.08] pt-4">
          <span className="flex items-center gap-2 text-sm font-medium text-white">
            <span className={`h-1.5 w-1.5 rounded-full ${auto ? "bg-violet-400 shadow-[0_0_8px_#a78bfa]" : "bg-zinc-600"}`} />
            {auto ? "Monitorando automaticamente" : "Monitoramento pausado"}
            <span className="text-zinc-500">(2s)</span>
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={auto}
            aria-label="Monitorar automaticamente"
            onClick={() => setAuto((v) => !v)}
            className={`relative h-6 w-11 shrink-0 rounded-full transition ${
              auto ? "bg-violet-500 shadow-[0_0_14px_rgba(139,92,246,0.55)]" : "bg-white/15"
            }`}
          >
            <span
              className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-all ${auto ? "left-6" : "left-1"}`}
            />
          </button>
        </div>

        <button
          type="button"
          onClick={checkNow}
          disabled={!order || checking}
          className="mf-btn mf-btn-secondary mt-3 h-10 w-full rounded-xl text-sm"
        >
          {checking ? "Consultando…" : "Consultar código agora"}
        </button>
        {err && <p className="mt-2 text-xs text-red-300">{err}</p>}

        <div className="mt-4 border-t border-white/[0.08] pt-3">
          <div className="flex items-center justify-between">
            <p className="text-sm text-zinc-400">Histórico</p>
            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-white/[0.08] px-1.5 text-[11px] text-zinc-300">
              {codes.length}
            </span>
          </div>
          {codes.length === 0 ? (
            <p className="mt-2 text-xs text-zinc-600">Nenhum código ainda.</p>
          ) : (
            <ul className="mt-2 max-h-28 space-y-1.5 overflow-y-auto">
              {codes.map((c, i) => (
                <li key={`${c.code}-${i}`} className="text-sm text-zinc-200">
                  <span className="font-mono">{c.code}</span>
                  {c.receivedAt
                    ? ` às ${new Date(c.receivedAt * 1000).toLocaleTimeString("pt-BR")}`
                    : ""}{" "}
                  - Sucesso
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </>
  );
}

function CopyButton({ value, label, primary = false }: { value: string | null; label: string; primary?: boolean }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const el = document.createElement("textarea");
      el.value = value;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      el.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <button
      type="button"
      onClick={copy}
      disabled={!value}
      className={`mf-btn shrink-0 rounded-lg text-xs ${
        primary ? "mf-btn-primary h-9 px-4" : "mf-btn-secondary h-8 px-3"
      }`}
    >
      {copied ? "Copiado!" : label}
    </button>
  );
}

type Tone = "amber" | "emerald" | "violet" | "zinc";

function statusInfo(order: MonitorOrder): { label: string; tone: Tone } {
  if (order.otp.length > 0) return { label: "Código recebido", tone: "emerald" };
  const map: Record<string, { label: string; tone: Tone }> = {
    waiting_code: { label: "Aguardando", tone: "amber" },
    completed: { label: "Concluído", tone: "emerald" },
    cancelled: { label: "Reembolsado", tone: "zinc" },
    expired: { label: "Expirado", tone: "zinc" },
  };
  return map[order.status] || { label: order.status, tone: "zinc" };
}

function Badge({ tone, dot = false, children }: { tone: Tone; dot?: boolean; children: React.ReactNode }) {
  const tones: Record<Tone, string> = {
    amber: "border-amber-400/40 bg-amber-500/10 text-amber-300",
    emerald: "border-emerald-400/40 bg-emerald-500/10 text-emerald-300",
    violet: "border-violet-400/40 bg-violet-500/10 text-violet-300",
    zinc: "border-white/10 bg-white/[0.04] text-zinc-400",
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] ${tones[tone]}`}
    >
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <dt className="text-zinc-400">{label}</dt>
      <dd className="truncate font-medium text-white">{value}</dd>
    </div>
  );
}

function formatClock(ms: number) {
  const total = Math.floor(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}
