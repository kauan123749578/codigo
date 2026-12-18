"use client";

import { useEffect, useState } from "react";
import { formatBRL } from "@/lib/format";
import { ServiceIcon } from "@/lib/service-icons";
import { IconCopyButton } from "@/components/icon-copy-button";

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
  const [copied, setCopied] = useState(false);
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

  async function copyLatest() {
    if (!latest) return;
    await navigator.clipboard.writeText(latest);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="mf-panel flex flex-col p-4 sm:p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-white">Pedido ativo</h2>
          <Badge status={order ? statusInfo(order) : null} />
        </div>

        {!order ? (
          <div className="mt-4 flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-white/10 px-4 py-10 text-center">
            <span className="text-2xl text-zinc-500" aria-hidden>✉</span>
            <p className="mt-2 text-sm font-semibold text-white">Nenhuma caixa ativa</p>
            <p className="mt-1 max-w-xs text-xs leading-relaxed text-zinc-500">
              Alugue uma caixa para começar. O pedido mais recente fica fixado aqui.
            </p>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="flex items-center gap-3">
              <ServiceIcon code={order.serviceCode} name={order.serviceName} size={18} className="h-10 w-10 rounded-xl" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white">{order.serviceName}</p>
                <p className="text-xs text-zinc-500">{order.domain === "icloud.com" ? "iCloud" : "Gmail"} temporário</p>
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-black/30 px-3 py-2.5">
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500">E-mail</p>
              <div className="mt-1 flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate font-mono text-sm text-white">
                  {order.email || "Gerando e-mail…"}
                </span>
                {order.email && <IconCopyButton value={order.email} title="Copiar e-mail" />}
              </div>
            </div>

            <dl className="divide-y divide-white/[0.06] text-sm">
              <Row label="Pedido" value={order.id.slice(-10)} mono />
              <Row
                label="Criado"
                value={new Date(order.createdAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
              />
              <Row label="Preço" value={formatBRL(order.priceBrl)} />
              {remaining !== null && <Row label="Prazo do código" value={formatClock(remaining)} mono />}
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

      <section className="mf-panel flex flex-col p-4 sm:p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-white">Monitor de OTP</h2>
          <Badge
            status={
              !order
                ? { label: "Sem pedido", tone: "amber" }
                : latest
                  ? { label: "Código recebido", tone: "emerald" }
                  : waiting
                    ? { label: auto ? "Monitorando" : "Pausado", tone: "violet" }
                    : statusInfo(order)
            }
          />
        </div>

        <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500">
          Código de verificação
        </p>
        <div className="mt-2 flex items-center gap-3 rounded-xl border border-white/10 bg-black/30 px-4 py-4">
          <span
            className={`min-w-0 flex-1 truncate font-mono text-3xl font-semibold tracking-[0.3em] ${
              latest ? "text-white" : "text-violet-300/60"
            }`}
          >
            {latest || "––––––"}
          </span>
          <button
            type="button"
            onClick={copyLatest}
            disabled={!latest}
            className="mf-btn mf-btn-primary h-10 shrink-0 rounded-lg px-4 text-sm"
          >
            {copied ? "Copiado!" : "Copiar"}
          </button>
        </div>
        <p className="mt-2 text-xs text-zinc-500">
          {!order
            ? "Alugue uma caixa para começar a monitorar os códigos."
            : latest
              ? "Código recebido. Pode copiar e colar no app."
              : waiting
                ? "Aguardando o e-mail com o código chegar na caixa…"
                : "Este pedido não está mais aguardando código."}
        </p>

        <button
          type="button"
          onClick={() => setAuto((v) => !v)}
          className="mt-4 flex items-center gap-2.5 text-left text-sm font-medium text-white"
        >
          <span
            className={`relative h-5 w-9 shrink-0 rounded-full transition ${auto ? "bg-violet-500" : "bg-white/15"}`}
          >
            <span
              className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${auto ? "left-[18px]" : "left-0.5"}`}
            />
          </span>
          Monitorar automaticamente <span className="text-zinc-500">(2s)</span>
        </button>

        <button
          type="button"
          onClick={checkNow}
          disabled={!order || checking}
          className="mf-btn mf-btn-secondary mt-3 h-10 w-full rounded-xl text-sm"
        >
          {checking ? "Consultando…" : "Consultar código agora"}
        </button>
        {err && <p className="mt-2 text-xs text-red-300">{err}</p>}

        <div className="mt-4 border-t border-white/[0.06] pt-3">
          <div className="flex items-center justify-between">
            <p className="font-mono text-[11px] text-zinc-500">Códigos recebidos</p>
            <span className="rounded-full bg-white/[0.06] px-2 py-0.5 font-mono text-[10px] text-zinc-400">
              {codes.length}
            </span>
          </div>
          {codes.length === 0 ? (
            <p className="mt-2 text-xs text-zinc-600">Nenhum código ainda.</p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {codes.map((c, i) => (
                <li key={`${c.code}-${i}`} className="flex items-center gap-2 text-sm">
                  <span className="font-mono tracking-widest text-white">{c.code}</span>
                  <span className="flex-1 text-[11px] text-zinc-500">
                    {c.receivedAt
                      ? new Date(c.receivedAt * 1000).toLocaleTimeString("pt-BR", { timeStyle: "short" })
                      : ""}
                  </span>
                  <IconCopyButton value={c.code} title="Copiar código" />
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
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

function Badge({ status }: { status: { label: string; tone: Tone } | null }) {
  const s = status || { label: "Aguardando", tone: "zinc" as Tone };
  const tones: Record<Tone, string> = {
    amber: "border-amber-400/30 bg-amber-500/10 text-amber-300",
    emerald: "border-emerald-400/30 bg-emerald-500/10 text-emerald-300",
    violet: "border-violet-400/30 bg-violet-500/10 text-violet-300",
    zinc: "border-white/10 bg-white/[0.04] text-zinc-400",
  };
  return (
    <span className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] ${tones[s.tone]}`}>
      {s.label}
    </span>
  );
}

function Row({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <dt className="text-zinc-500">{label}</dt>
      <dd className={`truncate text-white ${mono ? "font-mono text-[13px]" : ""}`}>{value}</dd>
    </div>
  );
}

function formatClock(ms: number) {
  const total = Math.floor(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}
