"use client";

import { useMemo, useState } from "react";
import { formatBRL } from "@/lib/format";
import { ServiceIcon } from "@/lib/service-icons";

export type AdminSale = {
  id: string;
  kind: string;
  title: string;
  serviceCode?: string;
  detail: string;
  account?: string | null;
  status: string;
  priceBrl: number;
  createdAt: string;
  userName: string;
  userEmail: string;
};

type Group = "received" | "cancelled" | "waiting";
type Filter = "all" | Group;

const PAGE_SIZE = 10;
const RECEIVED = ["completed", "received", "done", "delivered", "success", "paid"];
const CANCELLED = ["cancelled", "canceled", "expired", "failed", "refunded"];
const TZ = "America/Sao_Paulo";

const KIND_LABEL: Record<string, string> = {
  otp: "Gmail/iCloud",
  phone: "Número SMS",
  lote: "Lote",
  mailshop: "Gmail (compra)",
  proxy: "Proxy",
};

function groupOf(status: string): Group {
  if (RECEIVED.includes(status)) return "received";
  if (CANCELLED.includes(status)) return "cancelled";
  return "waiting";
}

const dayKey = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: TZ });

function formatDateTime(iso: string) {
  return new Date(iso)
    .toLocaleString("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" })
    .replace(",", "");
}

const shortId = (id: string) => id.slice(-6).toUpperCase();

export function AdminSales({ sales, onRefresh }: { sales: AdminSale[]; onRefresh: () => Promise<void> | void }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [copied, setCopied] = useState<string | null>(null);
  const [details, setDetails] = useState<AdminSale | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const kpis = useMemo(() => {
    const now = new Date();
    const today = dayKey(now);
    const yesterday = dayKey(new Date(now.getTime() - 86_400_000));
    let revToday = 0;
    let revYesterday = 0;
    let received = 0;
    let cancelled = 0;
    let receivedValue = 0;
    for (const s of sales) {
      const g = groupOf(s.status);
      const day = dayKey(new Date(s.createdAt));
      if (g !== "cancelled") {
        if (day === today) revToday += s.priceBrl;
        if (day === yesterday) revYesterday += s.priceBrl;
      }
      if (g === "received") {
        received++;
        receivedValue += s.priceBrl;
      }
      if (g === "cancelled") cancelled++;
    }
    const total = sales.length || 1;
    const delta = revYesterday > 0 ? ((revToday - revYesterday) / revYesterday) * 100 : null;
    return {
      revToday,
      delta,
      received,
      cancelled,
      receivedRate: (received / total) * 100,
      cancelledRate: (cancelled / total) * 100,
      ticket: received > 0 ? Math.round(receivedValue / received) : 0,
    };
  }, [sales]);

  const counts = useMemo(() => {
    const c = { all: sales.length, received: 0, cancelled: 0, waiting: 0 };
    for (const s of sales) c[groupOf(s.status)]++;
    return c;
  }, [sales]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sales.filter((s) => {
      if (filter !== "all" && groupOf(s.status) !== filter) return false;
      if (!q) return true;
      return [s.userName, s.userEmail, s.account || "", s.title, s.id].some((v) => v.toLowerCase().includes(q));
    });
  }, [sales, filter, query]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const rows = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const from = filtered.length === 0 ? 0 : (current - 1) * PAGE_SIZE + 1;
  const to = Math.min(current * PAGE_SIZE, filtered.length);

  async function copy(sale: AdminSale) {
    const value = sale.account || sale.id;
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
    setCopied(sale.id);
    setTimeout(() => setCopied((c) => (c === sale.id ? null : c)), 1500);
  }

  function exportCsv() {
    const header = ["id", "data", "tipo", "servico", "cliente", "email_cliente", "conta", "status", "valor_brl"];
    const cell = (v: string) => {
      const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const lines = filtered.map((s) =>
      [
        s.id,
        formatDateTime(s.createdAt),
        KIND_LABEL[s.kind] || s.kind,
        s.title,
        s.userName,
        s.userEmail,
        s.account || "",
        statusText(s.status),
        (s.priceBrl / 100).toFixed(2).replace(".", ","),
      ]
        .map(cell)
        .join(";")
    );
    const csv = "\uFEFF" + [header.join(";"), ...lines].join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `vendas-zayonotp-${dayKey(new Date())}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function refresh() {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  }

  const pageButtons = pageWindow(current, pages);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          label="Receita Hoje"
          value={formatBRL(kpis.revToday)}
          hint={
            kpis.delta === null ? (
              <span className="text-[#62626B]">Sem vendas ontem</span>
            ) : (
              <span className={kpis.delta >= 0 ? "text-[#22C55E]" : "text-[#F59E0B]"}>
                {kpis.delta >= 0 ? "+" : ""}
                {kpis.delta.toFixed(1)}% <span className="text-[#62626B]">vs ontem</span>
              </span>
            )
          }
          icon={<TrendIcon />}
        />
        <Kpi
          label="Vendas Concluídas"
          value={String(kpis.received)}
          hint={<span className="text-[#62626B]">Taxa: {kpis.receivedRate.toFixed(1)}%</span>}
          icon={<CheckIcon />}
        />
        <Kpi
          label="Cancelamentos"
          value={String(kpis.cancelled)}
          hint={<span className="text-[#F59E0B]/80">Taxa: {kpis.cancelledRate.toFixed(1)}%</span>}
          icon={<XIcon />}
        />
        <Kpi
          label="Ticket Médio"
          value={formatBRL(kpis.ticket)}
          hint={<span className="text-[#62626B]">Média das concluídas</span>}
          icon={<CardIcon />}
        />
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-2">
          <FilterPill active={filter === "all"} onClick={() => { setFilter("all"); setPage(1); }}>
            Todos ({counts.all})
          </FilterPill>
          <FilterPill active={filter === "received"} dot="bg-[#22C55E]" onClick={() => { setFilter("received"); setPage(1); }}>
            Recebido ({counts.received})
          </FilterPill>
          <FilterPill active={filter === "cancelled"} dot="bg-[#F59E0B]" onClick={() => { setFilter("cancelled"); setPage(1); }}>
            Cancelado ({counts.cancelled})
          </FilterPill>
          {counts.waiting > 0 && (
            <FilterPill active={filter === "waiting"} dot="bg-sky-400" onClick={() => { setFilter("waiting"); setPage(1); }}>
              Aguardando ({counts.waiting})
            </FilterPill>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1 sm:w-64 sm:flex-none">
            <svg className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#62626B]" width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
              <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.8" />
              <path d="m20 20-3.5-3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Filtrar por cliente..."
              className="h-9 w-full rounded-[10px] border border-[#1E1E26] bg-[#0F0F13] pl-9 pr-3 text-sm text-white outline-none transition placeholder:text-[#62626B] focus:border-white/25"
            />
          </div>
          <ToolButton onClick={exportCsv} disabled={filtered.length === 0}>
            <DownloadIcon /> Exportar CSV
          </ToolButton>
          <ToolButton onClick={refresh} disabled={refreshing}>
            <RefreshIcon spinning={refreshing} /> {refreshing ? "Atualizando…" : "Atualizar"}
          </ToolButton>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-[#1E1E26] bg-[#0F0F13]">
        <div className="border-b border-[#1E1E26] px-4 py-3 text-sm font-semibold text-white">Vendas recentes</div>

        {rows.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-[#62626B]">
            {sales.length === 0 ? "Nenhuma venda ainda." : "Nenhuma venda com esse filtro."}
          </p>
        ) : (
          <>
            <div className="hidden lg:block">
              <div className="grid grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)_minmax(0,0.9fr)_minmax(0,1.5fr)_minmax(0,0.75fr)_minmax(0,0.6fr)_auto] gap-3 border-b border-[#1E1E26] px-4 py-2.5 text-[10.5px] font-medium uppercase tracking-[0.08em] text-[#62626B]">
                <span>ID / Data</span>
                <span>Serviço</span>
                <span>Cliente</span>
                <span>E-mail / Conta</span>
                <span>Status</span>
                <span>Valor</span>
                <span className="w-[164px] text-right">Ações</span>
              </div>
              {rows.map((s) => (
                <div
                  key={`${s.kind}-${s.id}`}
                  className="grid grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)_minmax(0,0.9fr)_minmax(0,1.5fr)_minmax(0,0.75fr)_minmax(0,0.6fr)_auto] items-center gap-3 border-b border-[#1E1E26]/70 px-4 py-2.5 text-[13px] last:border-b-0 hover:bg-white/[0.015]"
                >
                  <span className="truncate font-mono text-xs tabular-nums text-[#9A9AA3]">
                    <span className="text-white">{shortId(s.id)}</span> • {formatDateTime(s.createdAt)}
                  </span>
                  <span className="flex min-w-0 items-center gap-2 text-white">
                    <ServiceIcon code={s.serviceCode || ""} name={s.title} size={13} className="h-6 w-6 shrink-0 rounded-md" />
                    <span className="truncate">{s.title}</span>
                  </span>
                  <span className="truncate text-[#9A9AA3]" title={s.userEmail}>
                    {s.userName}
                  </span>
                  <span className="truncate font-mono text-xs text-[#9A9AA3]" title={s.account || ""}>
                    {s.account || <span className="text-[#62626B]">{KIND_LABEL[s.kind] || s.kind}</span>}
                  </span>
                  <span>
                    <StatusPill status={s.status} />
                  </span>
                  <span className="font-mono text-[13px] tabular-nums text-white">{formatBRL(s.priceBrl)}</span>
                  <span className="flex w-[164px] justify-end gap-1.5">
                    <RowButton onClick={() => copy(s)}>
                      {copied === s.id ? <CheckSmall /> : <CopySmall />}
                      {copied === s.id ? "Copiado!" : "Copiar"}
                    </RowButton>
                    <RowButton onClick={() => setDetails(s)}>
                      <ListSmall /> Detalhes
                    </RowButton>
                  </span>
                </div>
              ))}
            </div>

            <div className="divide-y divide-[#1E1E26] lg:hidden">
              {rows.map((s) => (
                <div key={`${s.kind}-${s.id}`} className="space-y-2 px-4 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2 text-sm font-medium text-white">
                      <ServiceIcon code={s.serviceCode || ""} name={s.title} size={13} className="h-6 w-6 shrink-0 rounded-md" />
                      <span className="truncate">{s.title}</span>
                    </span>
                    <StatusPill status={s.status} />
                  </div>
                  <p className="truncate font-mono text-xs text-[#9A9AA3]">{s.account || KIND_LABEL[s.kind] || s.kind}</p>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="min-w-0 truncate text-[#62626B]">
                      {s.userName} · <span className="font-mono tabular-nums">{formatDateTime(s.createdAt)}</span>
                    </span>
                    <span className="shrink-0 font-mono text-sm tabular-nums text-white">{formatBRL(s.priceBrl)}</span>
                  </div>
                  <div className="flex gap-1.5">
                    <RowButton onClick={() => copy(s)}>
                      {copied === s.id ? <CheckSmall /> : <CopySmall />}
                      {copied === s.id ? "Copiado!" : "Copiar"}
                    </RowButton>
                    <RowButton onClick={() => setDetails(s)}>
                      <ListSmall /> Detalhes
                    </RowButton>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        <div className="flex flex-col gap-3 border-t border-[#1E1E26] px-4 py-3 text-xs text-[#62626B] sm:flex-row sm:items-center sm:justify-between">
          <span className="tabular-nums">
            Exibindo {from}–{to} de {filtered.length} vendas • Página {current} de {pages}
          </span>
          <div className="flex items-center gap-1.5">
            <PageButton disabled={current <= 1} onClick={() => setPage(current - 1)}>
              ‹ Anterior
            </PageButton>
            {pageButtons.map((n, i) =>
              n === null ? (
                <span key={`gap-${i}`} className="px-1">…</span>
              ) : (
                <PageButton key={n} active={n === current} onClick={() => setPage(n)}>
                  {n}
                </PageButton>
              )
            )}
            <PageButton disabled={current >= pages} onClick={() => setPage(current + 1)}>
              Próxima ›
            </PageButton>
          </div>
        </div>
      </div>

      {details && <DetailsModal sale={details} onClose={() => setDetails(null)} />}
    </div>
  );
}

function pageWindow(current: number, pages: number): Array<number | null> {
  if (pages <= 5) return Array.from({ length: pages }, (_, i) => i + 1);
  const set = new Set([1, pages, current - 1, current, current + 1].filter((n) => n >= 1 && n <= pages));
  const sorted = [...set].sort((a, b) => a - b);
  const out: Array<number | null> = [];
  sorted.forEach((n, i) => {
    if (i > 0 && n - sorted[i - 1] > 1) out.push(null);
    out.push(n);
  });
  return out;
}

function statusText(status: string) {
  const g = groupOf(status);
  return g === "received" ? "Recebido" : g === "cancelled" ? "Cancelado" : "Aguardando";
}

function StatusPill({ status }: { status: string }) {
  const g = groupOf(status);
  const cls =
    g === "received"
      ? "border-[#22C55E]/30 bg-[#22C55E]/10 text-[#22C55E]"
      : g === "cancelled"
        ? "border-[#F59E0B]/30 bg-[#F59E0B]/10 text-[#F59E0B]"
        : "border-sky-400/30 bg-sky-400/10 text-sky-300";
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium ${cls}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {statusText(status)}
    </span>
  );
}

function Kpi({ label, value, hint, icon }: { label: string; value: string; hint: React.ReactNode; icon: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-[#1E1E26] bg-[#0F0F13] px-4 py-3">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs text-[#9A9AA3]">{label}</span>
        {icon}
      </div>
      <p className="mt-1 text-xl font-semibold tabular-nums tracking-tight text-white">{value}</p>
      <p className="mt-0.5 text-[11px] tabular-nums">{hint}</p>
    </div>
  );
}

function FilterPill({ active, dot, onClick, children }: { active: boolean; dot?: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs tabular-nums transition ${
        active ? "border-white/40 bg-white/[0.06] text-white" : "border-[#1E1E26] bg-[#0F0F13] text-[#9A9AA3] hover:text-white"
      }`}
    >
      {dot && <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />}
      {children}
    </button>
  );
}

function ToolButton({ onClick, disabled, children }: { onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[#1E1E26] bg-[#0F0F13] px-3 text-xs font-medium text-white transition hover:border-white/20 disabled:opacity-50"
    >
      {children}
    </button>
  );
}

function RowButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-7 items-center gap-1 rounded-md border border-[#1E1E26] bg-[#111114] px-2 text-[11px] text-[#9A9AA3] transition hover:border-white/20 hover:text-white"
    >
      {children}
    </button>
  );
}

function PageButton({ active, disabled, onClick, children }: { active?: boolean; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex h-7 min-w-7 items-center justify-center rounded-md border px-2 text-xs tabular-nums transition disabled:opacity-40 ${
        active ? "border-white/40 bg-white/[0.06] text-white" : "border-[#1E1E26] bg-[#111114] text-[#9A9AA3] hover:text-white"
      }`}
    >
      {children}
    </button>
  );
}

function DetailsModal({ sale, onClose }: { sale: AdminSale; onClose: () => void }) {
  const rows: Array<[string, string]> = [
    ["ID", sale.id],
    ["Data", formatDateTime(sale.createdAt)],
    ["Tipo", KIND_LABEL[sale.kind] || sale.kind],
    ["Serviço", sale.title],
    ["Detalhe", sale.detail],
    ["Conta", sale.account || "—"],
    ["Cliente", sale.userName],
    ["E-mail do cliente", sale.userEmail],
    ["Status", `${statusText(sale.status)} (${sale.status})`],
    ["Valor", formatBRL(sale.priceBrl)],
  ];
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center px-4">
      <button type="button" aria-label="Fechar" onClick={onClose} className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
      <div className="relative z-10 w-full max-w-md rounded-xl border border-[#1E1E26] bg-[#0F0F13] p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-base font-semibold text-white">Detalhes da venda</h3>
          <button type="button" onClick={onClose} className="h-8 w-8 rounded-lg border border-[#1E1E26] text-[#9A9AA3] hover:text-white">
            ✕
          </button>
        </div>
        <dl className="divide-y divide-[#1E1E26] text-sm">
          {rows.map(([k, v]) => (
            <div key={k} className="flex items-center justify-between gap-4 py-2">
              <dt className="shrink-0 text-[#62626B]">{k}</dt>
              <dd className="min-w-0 truncate text-right font-mono text-xs tabular-nums text-white" title={v}>
                {v}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

const ip = { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", "aria-hidden": true } as const;

function TrendIcon() {
  return (
    <svg {...ip} className="text-[#9A9AA3]">
      <path d="m3 17 6-6 4 4 8-8M15 7h6v6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function CheckIcon() {
  return (
    <svg {...ip} className="text-[#22C55E]">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" />
      <path d="m8 12.5 2.5 2.5L16 9.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function XIcon() {
  return (
    <svg {...ip} className="text-[#F59E0B]">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" />
      <path d="m9 9 6 6m0-6-6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}
function CardIcon() {
  return (
    <svg {...ip} className="text-[#9A9AA3]">
      <rect x="3" y="5.5" width="18" height="13" rx="2.5" stroke="currentColor" strokeWidth="1.8" />
      <path d="M3 10h18" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}
function DownloadIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M12 4v11m0 0-4-4m4 4 4-4M5 19h14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function RefreshIcon({ spinning }: { spinning?: boolean }) {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden className={spinning ? "animate-spin" : ""}>
      <path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v4.5h-4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function CopySmall() {
  return (
    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="8" y="8" width="12" height="12" rx="2" stroke="currentColor" strokeWidth="2" />
      <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}
function CheckSmall() {
  return (
    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" aria-hidden className="text-[#22C55E]">
      <path d="m5 12.5 4.5 4.5L19 7.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function ListSmall() {
  return (
    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}
