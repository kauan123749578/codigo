"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { formatBRL } from "@/lib/format";
import { ServiceIcon } from "@/lib/service-icons";
import { IconCopyButton } from "@/components/icon-copy-button";

type HistoryItem = {
  id: string;
  kind: string;
  title: string;
  serviceCode: string;
  boxType: string;
  warehouse: number | null;
  target: string;
  lastCode: string | null;
  codeCount: number;
  status: string;
  quantity: number;
  priceBrl: number;
  createdAt: string;
};

const FILTERS = [
  ["all", "Tudo"],
  ["otp", "OTP"],
  ["lote", "Lote"],
  ["mailshop", "Gmail"],
  ["phone", "SMS"],
] as const;

const MOBILE_TABS = [
  ["all", "Tudo"],
  ["otp", "Aluguéis"],
  ["lote", "Compras em lote"],
  ["mailshop", "Compras de Gmail"],
  ["phone", "Números SMS"],
] as const;

const PAGE_SIZES = [10, 20, 50];

export default function HistoricoPage() {
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [flash, setFlash] = useState("");

  useEffect(() => {
    fetch("/api/history")
      .then((r) => r.json())
      .then((d) => setItems(d.items || []))
      .finally(() => setLoading(false));
  }, []);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (filter !== "all" && item.kind !== filter) return false;
      if (!q) return true;
      return [item.id, item.title, item.target, item.lastCode || ""]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [items, filter, query]);

  const pages = Math.max(1, Math.ceil(visible.length / pageSize));
  const current = Math.min(page, pages);
  const rows = visible.slice((current - 1) * pageSize, current * pageSize);
  const allOnPage = rows.length > 0 && rows.every((r) => picked.has(r.id));
  const exportRows = picked.size ? visible.filter((r) => picked.has(r.id)) : visible;

  function togglePage() {
    setPicked((prev) => {
      const next = new Set(prev);
      rows.forEach((r) => (allOnPage ? next.delete(r.id) : next.add(r.id)));
      return next;
    });
  }

  function toggle(id: string) {
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function notify(text: string) {
    setFlash(text);
    setTimeout(() => setFlash(""), 1600);
  }

  async function copyAll() {
    await navigator.clipboard.writeText(exportRows.map(toLine).join("\n"));
    notify(`${exportRows.length} pedido(s) copiados`);
  }

  async function shareAll() {
    const text = exportRows.map(toLine).join("\n");
    if (navigator.share) {
      await navigator.share({ title: "Meus pedidos — ZayonOTP", text }).catch(() => {});
    } else {
      await navigator.clipboard.writeText(text);
      notify("Copiado para compartilhar");
    }
  }

  async function shareOne(r: HistoryItem) {
    const text = toLine(r);
    if (navigator.share) {
      await navigator.share({ title: r.title, text }).catch(() => {});
    } else {
      await navigator.clipboard.writeText(text);
      notify("Copiado para compartilhar");
    }
  }

  function exportTxt() {
    download("historico.txt", exportRows.map(toLine).join("\n"), "text/plain");
  }

  function exportExcel() {
    const header = ["ID do pedido", "Serviço", "Tipo", "E-mail / Número", "Último código", "Códigos", "Preço", "Status", "Data e hora"];
    const lines = exportRows.map((r) =>
      [
        r.id,
        r.title,
        r.boxType,
        r.target,
        r.lastCode || "",
        String(r.codeCount),
        formatBRL(r.priceBrl),
        statusLabel(r.status),
        formatDate(r.createdAt),
      ]
        .map(csvCell)
        .join(";")
    );
    download("historico.csv", "\uFEFF" + [header.join(";"), ...lines].join("\r\n"), "text/csv");
  }

  return (
    <div className="w-full space-y-5">
      <div className="animate-fade-up">
        <h1
          className="text-3xl font-semibold tracking-tight"
          style={{ fontFamily: "var(--font-syne), sans-serif" }}
        >
          Histórico
        </h1>
        <p className="mt-1 text-zinc-400">Todos os pedidos da sua conta, com código, valor e data.</p>
      </div>

      <div className="mf-panel overflow-hidden">
        <div className="border-b border-white/[0.06] md:hidden">
          <div className="flex gap-5 overflow-x-auto px-4 [scrollbar-width:none]">
            {MOBILE_TABS.map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setFilter(id);
                  setPage(1);
                }}
                className={`shrink-0 border-b-2 py-3 text-sm font-medium transition ${
                  filter === id ? "border-violet-400 text-violet-300" : "border-transparent text-zinc-400"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="space-y-2.5 px-4 py-3">
            <div className="relative">
              <svg className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
                <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.8" />
                <path d="m20 20-3.5-3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
              <input
                className="mf-input h-10 w-full text-sm"
                style={{ paddingLeft: 34 }}
                placeholder="Buscar e-mail, código ou ID…"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <ToolbarButton onClick={shareAll} icon={<ShareIcon />} block>
                Compartilhar tudo
              </ToolbarButton>
              <ToolbarButton onClick={copyAll} icon={<CopyIcon />} block>
                Copiar tudo
              </ToolbarButton>
              <ToolbarButton onClick={exportTxt} icon={<FileIcon />} block>
                Exportar TXT
              </ToolbarButton>
              <ToolbarButton onClick={exportExcel} icon={<FileIcon />} block>
                Exportar Excel
              </ToolbarButton>
            </div>
            {flash && <p className="text-xs text-emerald-300">{flash}</p>}
            {rows.length > 0 && (
              <label className="flex items-center gap-2.5 rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2.5 text-sm text-zinc-300">
                <Checkbox checked={allOnPage} onChange={togglePage} />
                Selecionar tudo nesta página
              </label>
            )}
          </div>
        </div>

        <div className="hidden flex-col gap-3 border-b border-white/[0.06] px-4 py-3 md:flex lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            {FILTERS.map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setFilter(id);
                  setPage(1);
                }}
                className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                  filter === id
                    ? "border-white/30 bg-white text-black"
                    : "border-white/10 text-zinc-400 hover:text-white"
                }`}
              >
                {label}
              </button>
            ))}
            <input
              className="mf-input h-8 w-full py-1 text-xs sm:w-56"
              placeholder="Buscar ID, serviço, e-mail…"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {flash && <span className="text-xs text-emerald-300">{flash}</span>}
            <ToolbarButton onClick={shareAll} icon={<ShareIcon />}>
              Compartilhar tudo
            </ToolbarButton>
            <ToolbarButton onClick={copyAll} icon={<CopyIcon />}>
              Copiar tudo
            </ToolbarButton>
            <ToolbarButton onClick={exportTxt} icon={<FileIcon />}>
              Exportar TXT
            </ToolbarButton>
            <ToolbarButton onClick={exportExcel} icon={<FileIcon />}>
              Exportar Excel
            </ToolbarButton>
          </div>
        </div>

        {loading ? (
          <div className="px-4 py-10 text-center text-sm text-zinc-500">Carregando...</div>
        ) : visible.length === 0 ? (
          <div className="px-4 py-10 text-center text-sm text-zinc-500">
            Nenhum pedido encontrado.{" "}
            <Link href="/app/comprar" className="text-white underline underline-offset-2">
              Comprar códigos
            </Link>
          </div>
        ) : (
          <>
          <div className="space-y-2.5 px-4 pb-3 md:hidden">
            {rows.map((r) => (
              <div
                key={`m-${r.kind}-${r.id}`}
                className={`rounded-xl border border-white/10 p-3.5 ${picked.has(r.id) ? "bg-white/[0.05]" : "bg-white/[0.02]"}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <span className="pt-0.5">
                      <Checkbox checked={picked.has(r.id)} onChange={() => toggle(r.id)} />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <ServiceIcon code={r.serviceCode} name={r.title} size={12} className="h-5 w-5 rounded-md" />
                        <span className="truncate font-semibold text-white">{r.title}</span>
                        <Tag tone={r.boxType === "iCloud" ? "violet" : "green"}>{r.boxType}</Tag>
                      </div>
                      {r.warehouse && (
                        <div className="mt-1.5">
                          <Tag tone="cyan">Armazém {r.warehouse}</Tag>
                        </div>
                      )}
                    </div>
                  </div>
                  <StatusBadge status={r.status} />
                </div>

                <div className="mt-3 flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1">
                    <span className="truncate text-[15px] text-zinc-100">{r.target}</span>
                    {r.target.includes("@") || /^\+?\d{6,}$/.test(r.target) ? (
                      <IconCopyButton value={r.target} title="Copiar" />
                    ) : null}
                  </div>
                  <button
                    type="button"
                    onClick={() => shareOne(r)}
                    className="shrink-0 p-1 text-zinc-400 transition hover:text-white"
                    aria-label="Compartilhar"
                  >
                    <ShareIcon />
                  </button>
                </div>

                <div className="mt-3 space-y-1.5 text-xs text-zinc-400">
                  <div className="flex items-center gap-1.5">
                    <span>Último código:</span>
                    {r.lastCode ? (
                      <>
                        <span className="rounded-md border border-violet-400/25 bg-violet-500/10 px-1.5 py-0.5 font-mono text-xs text-violet-200">
                          {r.lastCode}
                        </span>
                        {r.codeCount > 1 && <span className="text-zinc-500">+{r.codeCount - 1}</span>}
                        <IconCopyButton value={r.lastCode} title="Copiar código" />
                      </>
                    ) : (
                      <span className="text-zinc-600">—</span>
                    )}
                  </div>
                  <p>
                    Códigos: <span className="font-semibold text-zinc-200">{r.codeCount}</span> · {formatDate(r.createdAt)}
                  </p>
                  <p className="text-sm font-semibold text-white">
                    {formatBRL(r.priceBrl)}
                    {r.quantity > 1 && <span className="ml-1 text-xs font-normal text-zinc-500">×{r.quantity}</span>}
                  </p>
                  <div className="flex items-center gap-1">
                    <span>ID do pedido:</span>
                    <span className="font-mono text-zinc-200">{r.id.slice(-16)}</span>
                    <IconCopyButton value={r.id} title="Copiar ID" />
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[920px] text-sm">
              <thead>
                <tr className="border-b border-white/[0.06] bg-white/[0.02] text-left text-xs font-semibold text-zinc-400">
                  <th className="w-10 px-4 py-3">
                    <Checkbox checked={allOnPage} onChange={togglePage} />
                  </th>
                  <th className="px-3 py-3">ID do pedido</th>
                  <th className="px-3 py-3">Serviço</th>
                  <th className="px-3 py-3">E-mail</th>
                  <th className="px-3 py-3">Último código</th>
                  <th className="px-3 py-3 text-right">Preço</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-4 py-3">Data e hora</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {rows.map((r) => (
                  <tr
                    key={`${r.kind}-${r.id}`}
                    className={`transition hover:bg-white/[0.025] ${picked.has(r.id) ? "bg-white/[0.035]" : ""}`}
                  >
                    <td className="px-4 py-3 align-middle">
                      <Checkbox checked={picked.has(r.id)} onChange={() => toggle(r.id)} />
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-1">
                        <span className="font-mono text-[13px] text-zinc-200">{r.id.slice(-16)}</span>
                        <IconCopyButton value={r.id} title="Copiar ID" />
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-start gap-2">
                        <ServiceIcon code={r.serviceCode} name={r.title} size={12} className="mt-0.5 h-5 w-5 rounded-md" />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="max-w-[180px] truncate text-zinc-100">{r.title}</span>
                            <Tag tone={r.boxType === "iCloud" ? "violet" : "green"}>{r.boxType}</Tag>
                          </div>
                          {r.warehouse && (
                            <div className="mt-1">
                              <Tag tone="cyan">Armazém {r.warehouse}</Tag>
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-1">
                        <span className="max-w-[230px] truncate text-zinc-300">{r.target}</span>
                        {r.target.includes("@") || /^\+?\d{6,}$/.test(r.target) ? (
                          <IconCopyButton value={r.target} title="Copiar e-mail" />
                        ) : null}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      {r.lastCode ? (
                        <div className="flex items-center gap-1.5">
                          <span className="rounded-md border border-violet-400/25 bg-violet-500/10 px-1.5 py-0.5 font-mono text-xs text-violet-200">
                            {r.lastCode}
                          </span>
                          {r.codeCount > 1 && <span className="text-xs text-zinc-500">+{r.codeCount - 1}</span>}
                          <IconCopyButton value={r.lastCode} title="Copiar código" />
                        </div>
                      ) : (
                        <span className="text-zinc-600">—</span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right font-medium text-white">
                      {formatBRL(r.priceBrl)}
                      {r.quantity > 1 && <span className="ml-1 text-xs text-zinc-500">×{r.quantity}</span>}
                    </td>
                    <td className="px-3 py-3">
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-zinc-500">{formatDate(r.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}

        {!loading && visible.length > 0 && (
          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-white/[0.06] px-4 py-3 text-xs text-zinc-400">
            {picked.size > 0 && (
              <button type="button" onClick={() => setPicked(new Set())} className="mr-auto text-zinc-500 hover:text-white">
                {picked.size} selecionado(s) · limpar
              </button>
            )}
            <span>
              {visible.length} pedido{visible.length === 1 ? "" : "s"}
            </span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="rounded-lg border border-white/10 bg-[#0c0c0e] px-2 py-1 text-xs text-zinc-300"
            >
              {PAGE_SIZES.map((n) => (
                <option key={n} value={n}>
                  {n} / página
                </option>
              ))}
            </select>
            <div className="flex items-center gap-1">
              <PageButton disabled={current === 1} onClick={() => setPage(current - 1)}>
                ‹
              </PageButton>
              {Array.from({ length: pages }, (_, i) => i + 1)
                .filter((n) => n === 1 || n === pages || Math.abs(n - current) <= 1)
                .map((n) => (
                  <PageButton key={n} active={n === current} onClick={() => setPage(n)}>
                    {n}
                  </PageButton>
                ))}
              <PageButton disabled={current === pages} onClick={() => setPage(current + 1)}>
                ›
              </PageButton>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function toLine(r: HistoryItem) {
  return [r.id, r.title, r.target, r.lastCode || "-", formatBRL(r.priceBrl), statusLabel(r.status), formatDate(r.createdAt)].join(" | ");
}

function csvCell(value: string) {
  return /[;"\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type: `${type};charset=utf-8` }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function statusLabel(status: string) {
  const labels: Record<string, string> = {
    waiting_code: "Aguardando",
    waiting: "Aguardando",
    completed: "Concluído",
    cancelled: "Cancelado",
    expired: "Expirado",
    pending: "Pendente",
    paid: "Pago",
    done: "Concluído",
    failed: "Falhou",
  };
  return labels[status] || status;
}

function StatusBadge({ status }: { status: string }) {
  const tone =
    status === "completed" || status === "done" || status === "paid"
      ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-300"
      : status === "cancelled" || status === "failed"
        ? "border-red-400/30 bg-red-500/10 text-red-300"
        : status === "expired"
          ? "border-zinc-500/30 bg-zinc-500/10 text-zinc-400"
          : "border-amber-400/30 bg-amber-500/10 text-amber-300";
  return <span className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-medium ${tone}`}>{statusLabel(status)}</span>;
}

function Tag({ tone, children }: { tone: "green" | "violet" | "cyan"; children: React.ReactNode }) {
  const tones = {
    green: "border-emerald-400/30 bg-emerald-500/10 text-emerald-300",
    violet: "border-violet-400/30 bg-violet-500/10 text-violet-300",
    cyan: "border-cyan-400/30 bg-cyan-500/10 text-cyan-300",
  };
  return <span className={`inline-flex rounded border px-1.5 py-px text-[10px] font-medium ${tones[tone]}`}>{children}</span>;
}

function Checkbox({ checked, onChange }: { checked: boolean; onChange: () => void }) {
  return (
    <input
      type="checkbox"
      checked={checked}
      onChange={onChange}
      className="h-4 w-4 cursor-pointer rounded border-white/20 bg-transparent accent-white"
    />
  );
}

function ToolbarButton({
  onClick,
  icon,
  children,
  block = false,
}: {
  onClick: () => void;
  icon: React.ReactNode;
  children: React.ReactNode;
  block?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] text-xs font-medium text-zinc-300 transition hover:border-white/25 hover:text-white ${
        block ? "h-10 justify-center whitespace-nowrap px-2 text-[12.5px]" : "px-2.5 py-1.5"
      }`}
    >
      {icon}
      {children}
    </button>
  );
}

function PageButton({
  children,
  onClick,
  disabled,
  active,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`flex h-7 min-w-7 items-center justify-center rounded-md border px-2 text-xs transition disabled:opacity-30 ${
        active ? "border-white/40 bg-white text-black" : "border-transparent text-zinc-400 hover:text-white"
      }`}
    >
      {children}
    </button>
  );
}

function ShareIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="18" cy="5" r="2.5" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="6" cy="12" r="2.5" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="18" cy="19" r="2.5" stroke="currentColor" strokeWidth="1.8" />
      <path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function CopyIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="8" y="8" width="12" height="12" rx="2" stroke="currentColor" strokeWidth="1.8" />
      <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function FileIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M7 3h7l5 5v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z" stroke="currentColor" strokeWidth="1.8" />
      <path d="M14 3v5h5" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}
