"use client";

import { useCallback, useEffect, useState } from "react";
import { formatBRL } from "@/lib/format";
import { ServiceIcon } from "@/lib/service-icons";
import { featuredRank } from "@/lib/featured-services";
import { Picker } from "@/components/picker";
import { IconCopyButton } from "@/components/icon-copy-button";
import { WarehousePicker, type PickerWarehouse } from "@/components/warehouse-picker";
import { warehousePrice, warehouseStock, type SelectableWarehouse } from "@/lib/warehouses";

type Domain = "gmail.com" | "icloud.com";
type Offer = { priceBrlCentavos: number; stock: number; available: boolean };
type Svc = { code: string; name: string; gmail: Offer; icloud: Offer | null; warehouses: PickerWarehouse[] };
type Lote = {
  id: string;
  title: string;
  quantity: number;
  priceBrl: number;
  status: string;
  createdAt: string;
  payload: { received?: number; requested?: number };
};
type Box = { id: string; email: string | null; status: string; otp: Array<{ code: string; receivedAt: number }> };

const MIN_QTY = 2;
const MAX_QTY = 200;

export default function LotePage() {
  const [tab, setTab] = useState<"buy" | "mine">("buy");
  const [services, setServices] = useState<Svc[]>([]);
  const [lotes, setLotes] = useState<Lote[]>([]);
  const [domain, setDomain] = useState<Domain>("gmail.com");
  const [code, setCode] = useState("");
  const [quantity, setQuantity] = useState(10);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [result, setResult] = useState<{ lote: Lote; boxes: Box[] } | null>(null);
  const [pickedWh, setPickedWh] = useState<SelectableWarehouse>(99);

  const loadList = useCallback(
    () =>
      fetch("/api/lote")
        .then((r) => r.json())
        .then((d) => {
          setServices(
            [...(d.services || [])].sort((a: Svc, b: Svc) => featuredRank(a.name) - featuredRank(b.name))
          );
          setLotes(d.orders || []);
        }),
    []
  );

  useEffect(() => {
    loadList();
  }, [loadList]);

  const openLote = useCallback((lote: Lote) => {
    fetch(`/api/lote?id=${lote.id}`)
      .then((r) => r.json())
      .then((d) => setResult({ lote, boxes: d.boxes || [] }));
  }, []);

  const resultId = result?.lote.id;
  const hasWaiting = result?.boxes.some((b) => b.status === "waiting_code") ?? false;
  useEffect(() => {
    if (!resultId || !hasWaiting) return;
    const timer = setInterval(() => {
      fetch(`/api/lote?id=${resultId}`)
        .then((r) => r.json())
        .then((d) => setResult((prev) => (prev && prev.lote.id === resultId ? { ...prev, boxes: d.boxes || [] } : prev)));
    }, 8000);
    return () => clearInterval(timer);
  }, [resultId, hasWaiting]);

  const available = services.filter((s) => (domain === "icloud.com" ? s.icloud : s.gmail));
  const service = available.find((s) => s.code === code) ||
    available.find((s) => s.code === "ig") ||
    available[0] ||
    null;
  const offer = service ? (domain === "icloud.com" ? service.icloud : service.gmail) : null;
  const whStock = service ? warehouseStock(service.warehouses, domain, pickedWh) : null;
  const warehouse: SelectableWarehouse = whStock && whStock > 0 ? pickedWh : 99;
  const unitPrice =
    (service && warehousePrice(service.warehouses, domain, warehouse)) ?? offer?.priceBrlCentavos ?? 0;
  const total = offer ? unitPrice * quantity : 0;

  async function buy() {
    if (!service || !offer) return;
    setBusy(true);
    setErr("");
    try {
      const res = await fetch("/api/lote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ service: service.code, domain, quantity, warehouse }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErr(data.error || "Falha na compra do lote");
        return;
      }
      setResult({
        lote: data.order,
        boxes: (data.boxes || []).map((b: Box & { otpJson?: string }) => ({
          id: b.id,
          email: b.email,
          status: b.status,
          otp: JSON.parse(b.otpJson || "[]"),
        })),
      });
      loadList();
    } catch {
      setErr("Erro de conexão");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="w-full space-y-5">
      <div className="animate-fade-up">
        <h1
          className="text-3xl font-semibold tracking-tight"
          style={{ fontFamily: "var(--font-syne), sans-serif" }}
        >
          Aluguel em lote
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-zinc-400">
          Compre várias caixas de uma vez. Você recebe a lista de e-mails na hora e os códigos aparecem
          aqui conforme chegam. Pode exportar tudo para usar nos seus scripts.
        </p>
      </div>

      <div className="flex gap-6 border-b border-white/[0.08] text-sm">
        {(
          [
            ["buy", "Comprar lote"],
            ["mine", "Meus lotes"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`-mb-px border-b-2 pb-2.5 font-medium transition ${
              tab === id ? "border-violet-400 text-white" : "border-transparent text-zinc-500 hover:text-zinc-300"
            }`}
          >
            {label}
            {id === "mine" && lotes.length > 0 && (
              <span className="ml-1.5 rounded-full bg-white/[0.08] px-1.5 py-px text-[10px] text-zinc-400">
                {lotes.length}
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[360px_minmax(0,1fr)] lg:items-start">
        {tab === "buy" ? (
          <aside className="mf-panel space-y-4 p-4 sm:p-5">
            <h2 className="text-sm font-semibold text-white">Comprar um novo lote</h2>

            <div>
              <p className="mb-1.5 text-xs font-medium text-zinc-400">Domínio do e-mail</p>
              <div className="grid grid-cols-2 gap-1 rounded-lg border border-white/10 bg-white/[0.03] p-1">
                {(["gmail.com", "icloud.com"] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => {
                      setDomain(d);
                      if (d === "icloud.com" && service && !service.icloud) setCode("");
                    }}
                    className={`rounded-md py-1.5 text-sm transition ${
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
                placeholder="Buscar serviços..."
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

            <div>
              <p className="mb-1.5 text-xs font-medium text-zinc-400">Quantidade</p>
              <div className="flex h-10 overflow-hidden rounded-lg border border-white/10 bg-white/[0.03]">
                <input
                  type="number"
                  min={MIN_QTY}
                  max={MAX_QTY}
                  value={quantity}
                  onChange={(e) =>
                    setQuantity(Math.min(MAX_QTY, Math.max(MIN_QTY, Math.floor(Number(e.target.value) || MIN_QTY))))
                  }
                  className="min-w-0 flex-1 bg-transparent px-3 text-sm text-white outline-none"
                />
                <span className="flex items-center border-l border-white/10 px-3 text-xs text-zinc-400">caixas</span>
              </div>
              <p className="mt-1 text-[11px] text-zinc-600">
                De {MIN_QTY} a {MAX_QTY} caixas por lote.
              </p>
            </div>

            {offer && (
              <div className="space-y-1 border-t border-white/[0.06] pt-3 text-sm">
                <div className="flex justify-between text-zinc-400">
                  <span>Preço por caixa</span>
                  <span>{formatBRL(unitPrice)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-400">Total</span>
                  <span className="font-semibold text-white">{formatBRL(total)}</span>
                </div>
              </div>
            )}

            <p className="text-xs leading-relaxed text-zinc-500">
              Se o estoque acabar no meio, você só paga as caixas entregues. Caixa que não receber código
              em 25 minutos é <span className="font-semibold text-zinc-300">reembolsada automaticamente</span>.
            </p>

            <button
              type="button"
              disabled={busy || !offer || !offer.available}
              onClick={buy}
              className="mf-btn mf-btn-primary h-11 w-full rounded-xl text-sm"
            >
              {busy ? "Comprando lote…" : offer && !offer.available ? "Sem estoque" : "Comprar lote"}
            </button>
            {err && <p className="text-xs text-red-300">{err}</p>}
          </aside>
        ) : (
          <aside className="mf-panel overflow-hidden">
            <h2 className="px-4 py-3.5 text-sm font-semibold text-white sm:px-5">Meus lotes</h2>
            {lotes.length === 0 ? (
              <p className="border-t border-white/[0.06] px-5 py-10 text-center text-sm text-zinc-500">
                Nenhum lote comprado ainda.
              </p>
            ) : (
              <ul className="max-h-[32rem] divide-y divide-white/[0.05] overflow-y-auto border-t border-white/[0.06]">
                {lotes.map((l) => (
                  <li key={l.id}>
                    <button
                      type="button"
                      onClick={() => openLote(l)}
                      className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-white/[0.03] sm:px-5 ${
                        result?.lote.id === l.id ? "bg-white/[0.04]" : ""
                      }`}
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm text-white">{l.title}</span>
                        <span className="text-[11px] text-zinc-500">
                          {new Date(l.createdAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
                        </span>
                      </span>
                      <span className="shrink-0 text-sm font-semibold text-white">{formatBRL(l.priceBrl)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </aside>
        )}

        <ResultPanel result={result} />
      </div>
    </div>
  );
}

function ResultPanel({ result }: { result: { lote: Lote; boxes: Box[] } | null }) {
  const boxes = result?.boxes || [];
  const withCode = boxes.filter((b) => b.otp.length > 0).length;

  function lines() {
    return boxes
      .map((b) => [b.email || "", b.otp[b.otp.length - 1]?.code || ""].filter(Boolean).join(" | "))
      .join("\n");
  }

  function exportTxt() {
    const blob = new Blob([lines()], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `lote-${result?.lote.id.slice(-8) || "zayon"}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="mf-panel overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3.5 sm:px-5">
        <h2 className="text-sm font-semibold text-white">Resultado</h2>
        {boxes.length > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-zinc-500">
              {withCode}/{boxes.length} com código
            </span>
            <button
              type="button"
              onClick={() => navigator.clipboard.writeText(lines())}
              className="mf-btn mf-btn-secondary h-8 rounded-lg px-3 text-xs"
            >
              Copiar tudo
            </button>
            <button type="button" onClick={exportTxt} className="mf-btn mf-btn-secondary h-8 rounded-lg px-3 text-xs">
              Exportar TXT
            </button>
          </div>
        )}
      </div>

      {!result ? (
        <div className="border-t border-white/[0.06] px-4 pb-14 pt-10 text-center text-sm text-zinc-500">
          <svg width="44" height="44" viewBox="0 0 24 24" fill="none" className="mx-auto mb-2 text-zinc-700" aria-hidden>
            <path d="M4 13h4l2 3h4l2-3h4v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-5Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
            <path d="M4 13 6.5 5h11L20 13" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
          </svg>
          Nenhum lote aberto. Compre um lote ou escolha um em Meus lotes.
        </div>
      ) : (
        <>
          <p className="border-t border-white/[0.06] px-4 py-2.5 text-xs text-zinc-400 sm:px-5">
            {result.lote.title} · {formatBRL(result.lote.priceBrl)}
            {result.lote.payload?.requested && result.lote.payload.requested > boxes.length
              ? ` · ${result.lote.payload.requested - boxes.length} não entregues (reembolsadas)`
              : ""}
          </p>
          <ul className="max-h-[32rem] divide-y divide-white/[0.05] overflow-y-auto border-t border-white/[0.06]">
            {boxes.map((b, i) => {
              const last = b.otp[b.otp.length - 1];
              return (
                <li key={b.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5 sm:px-5">
                  <span className="w-6 shrink-0 font-mono text-[11px] text-zinc-600">{i + 1}</span>
                  <span className="flex min-w-0 flex-1 items-center gap-1">
                    <span className="truncate font-mono text-xs text-zinc-300">{b.email || "—"}</span>
                    {b.email && <IconCopyButton value={b.email} title="Copiar e-mail" />}
                  </span>
                  {last ? (
                    <span className="flex items-center gap-1">
                      <span className="rounded-md border border-violet-400/25 bg-violet-500/10 px-2 py-0.5 font-mono text-xs text-violet-200">
                        {last.code}
                      </span>
                      <IconCopyButton value={last.code} title="Copiar código" />
                    </span>
                  ) : b.status === "waiting_code" ? (
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-zinc-500">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-400" /> Aguardando
                    </span>
                  ) : (
                    <span className="text-[11px] text-zinc-500">
                      {b.status === "cancelled" ? "Sem código · reembolsada" : b.status}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
