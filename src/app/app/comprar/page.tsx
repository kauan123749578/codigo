"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatBRL } from "@/lib/format";
import { ServiceIcon } from "@/lib/service-icons";
import { featuredRank } from "@/lib/featured-services";
import { IconCopyButton } from "@/components/icon-copy-button";

type Domain = "gmail.com" | "icloud.com";

type CatalogWarehouse = {
  id: number;
  domain: Domain;
  stock: number;
};

type Offer = {
  priceBrlCentavos: number;
  stock: number;
  available: boolean;
};

type CatalogService = {
  code: string;
  name: string;
  gmail: Offer;
  icloud: Offer | null;
  warehouses?: CatalogWarehouse[];
  otpPolicy?: string;
};

type SortKey = "featured" | "name" | "gmailStock" | "icloudStock";

export default function ComprarPage() {
  const router = useRouter();
  const [services, setServices] = useState<CatalogService[]>([]);
  const [loading, setLoading] = useState(true);
  const [canIcloud, setCanIcloud] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "featured", dir: 1 });
  const [buying, setBuying] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const fetchServices = useCallback(
    () =>
      fetch("/api/services")
        .then((r) => r.json())
        .then((d) => {
          setServices(d.services || []);
          setCanIcloud(Boolean(d.canIcloud));
          setUpdatedAt(Date.now());
          setNow(Date.now());
        })
        .finally(() => {
          setRefreshing(false);
          setLoading(false);
        }),
    []
  );

  function load() {
    setRefreshing(true);
    fetchServices();
  }

  useEffect(() => {
    fetchServices();
    const tick = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(tick);
  }, [fetchServices]);

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    const list = services.filter(
      (s) => !q || s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q)
    );
    return list.sort((a, b) => {
      switch (sort.key) {
        case "name":
          return a.name.localeCompare(b.name) * sort.dir;
        case "gmailStock":
          return (a.gmail.stock - b.gmail.stock) * sort.dir;
        case "icloudStock":
          return ((a.icloud?.stock ?? -1) - (b.icloud?.stock ?? -1)) * sort.dir;
        default:
          return featuredRank(a.name) - featuredRank(b.name);
      }
    });
  }, [services, query, sort]);

  function toggleSort(key: SortKey) {
    setSort((prev) =>
      prev.key === key ? { key, dir: prev.dir === 1 ? -1 : 1 } : { key, dir: key === "name" ? 1 : -1 }
    );
  }

  async function buy(code: string, domain: Domain) {
    const key = `${code}:${domain}`;
    setBuying(key);
    setError("");
    setSuccess("");
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ service: code, domain, quantity: 1 }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Falha na compra");
        return;
      }
      setSuccess("Pedido criado! Abrindo caixa de entrada...");
      router.push("/app/inbox");
      router.refresh();
    } catch {
      setError("Erro de conexão");
    } finally {
      setBuying(null);
    }
  }

  return (
    <div className="w-full space-y-5">
      <div className="animate-fade-up">
        <h1
          className="text-3xl font-semibold tracking-tight"
          style={{ fontFamily: "var(--font-syne), sans-serif" }}
        >
          Serviços
        </h1>
        <p className="mt-1 max-w-3xl text-sm text-zinc-400">
          Preço e caixas restantes de cada serviço, por tipo de caixa ({canIcloud ? "Gmail / iCloud" : "Gmail"}). O estoque é
          atualizado a cada 30–60 segundos; clique em Atualizar estoque para ver os números mais recentes.
        </p>
        <button
          type="button"
          onClick={load}
          disabled={refreshing}
          className="mt-3 inline-flex items-center gap-2 rounded-lg bg-white px-3.5 py-2 text-sm font-semibold text-black transition hover:bg-zinc-200 disabled:opacity-60"
        >
          <RefreshIcon spinning={refreshing} />
          Atualizar estoque
        </button>
      </div>

      <div className="grid max-w-xl grid-cols-2 gap-2">
        <span className="flex items-center justify-center gap-2 rounded-xl border border-white/40 bg-white/[0.06] px-4 py-2.5 text-sm font-medium text-white">
          <MailIcon /> Aluguel de {canIcloud ? "Gmail / iCloud" : "Gmail"}
        </span>
        <Link
          href="/app/sms"
          className="flex items-center justify-center gap-2 rounded-xl border border-white/10 px-4 py-2.5 text-sm text-zinc-400 transition hover:border-white/25 hover:text-white"
        >
          <PhoneIcon /> Aluguel de números
        </Link>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</div>
      )}
      {success && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
          {success}
        </div>
      )}

      <div className="mf-panel overflow-hidden">
        <div className="space-y-2 px-4 pt-4">
          <label className="relative block">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500">
              <SearchIcon />
            </span>
            <input
              className="mf-input h-10 w-full text-sm"
              style={{ paddingLeft: "2.25rem" }}
              placeholder="Buscar por nome ou código do serviço"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <p className="pb-2 text-xs text-zinc-500">
            {filtered.length} serviço{filtered.length === 1 ? "" : "s"} · atualizado{" "}
            {updatedAt ? relativeTime(now - updatedAt) : "…"}
          </p>
        </div>

        {loading ? (
          <div className="px-4 py-10 text-center text-sm text-zinc-500">Carregando serviços...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-sm">
              <thead>
                <tr className="border-y border-white/[0.06] bg-white/[0.02] text-xs font-semibold text-zinc-400">
                  <SortTh label="Serviço" active={sort.key === "name"} dir={sort.dir} onClick={() => toggleSort("name")} className="pl-4 text-left" />
                  <th className="px-3 py-3 text-left">Código</th>
                  <th className="px-3 py-3 text-right">Preço Gmail</th>
                  {canIcloud && <th className="px-3 py-3 text-right">Preço iCloud</th>}
                  <SortTh label="Estoque Gmail" active={sort.key === "gmailStock"} dir={sort.dir} onClick={() => toggleSort("gmailStock")} className="text-right" />
                  {canIcloud && <SortTh label="Estoque iCloud" active={sort.key === "icloudStock"} dir={sort.dir} onClick={() => toggleSort("icloudStock")} className="text-right" />}
                  <th className="px-3 py-3 text-right">Códigos OTP</th>
                  <th className="px-3 py-3 text-right">Comprar</th>
                  <th className="px-4 py-3 text-left">Atualizado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {filtered.map((s) => {
                  const gmailWh = countWh(s, "gmail.com");
                  const icloudWh = countWh(s, "icloud.com");
                  return (
                    <tr key={s.code} className="transition hover:bg-white/[0.025]">
                      <td className="py-3 pl-4 pr-3">
                        <div className="flex items-center gap-2.5">
                          <ServiceIcon code={s.code} name={s.name} size={13} className="h-6 w-6 rounded-md" />
                          <span className="max-w-[200px] truncate text-zinc-100">{s.name}</span>
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-1">
                          <span className="font-mono text-[13px] text-zinc-300">{s.code}</span>
                          <IconCopyButton value={s.code} title="Copiar código" />
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right">
                        <PriceCell price={s.gmail.priceBrlCentavos} warehouses={gmailWh} />
                      </td>
                      {canIcloud && (
                        <td className="px-3 py-3 text-right">
                          {s.icloud ? <PriceCell price={s.icloud.priceBrlCentavos} warehouses={icloudWh} /> : <Dash />}
                        </td>
                      )}
                      <td className="px-3 py-3 text-right">
                        <StockChip value={s.gmail.stock} tone="green" />
                      </td>
                      {canIcloud && (
                        <td className="px-3 py-3 text-right">
                          {s.icloud ? <StockChip value={s.icloud.stock} tone="violet" /> : <Dash />}
                        </td>
                      )}
                      <td className="px-3 py-3 text-right">
                        <OtpPolicy value={s.otpPolicy || "Ilimitado"} />
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex justify-end gap-1.5">
                          <BuyButton
                            label="Gmail"
                            disabled={!s.gmail.available || buying !== null}
                            loading={buying === `${s.code}:gmail.com`}
                            onClick={() => buy(s.code, "gmail.com")}
                          />
                          {s.icloud && (
                            <BuyButton
                              label="iCloud"
                              disabled={!s.icloud.available || buying !== null}
                              loading={buying === `${s.code}:icloud.com`}
                              onClick={() => buy(s.code, "icloud.com")}
                            />
                          )}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-zinc-500">
                        {updatedAt ? relativeTime(now - updatedAt) : "—"}
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={canIcloud ? 9 : 7} className="px-4 py-10 text-center text-sm text-zinc-500">
                      Nenhum serviço encontrado.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function countWh(s: CatalogService, domain: Domain) {
  return (s.warehouses || []).filter((w) => w.domain === domain).length;
}

function relativeTime(ms: number) {
  const sec = Math.floor(ms / 1000);
  if (sec < 30) return "agora mesmo";
  if (sec < 60) return `há ${sec}s`;
  return `há ${Math.floor(sec / 60)} min`;
}

function PriceCell({ price, warehouses }: { price: number; warehouses: number }) {
  return (
    <div className="flex flex-col items-end gap-1">
      <span className="font-semibold text-white">{formatBRL(price)}</span>
      {warehouses > 0 && (
        <span className="rounded bg-white/[0.06] px-1.5 py-px text-[10px] text-zinc-400">
          {warehouses} {warehouses === 1 ? "armazém" : "armazéns"}
        </span>
      )}
    </div>
  );
}

function StockChip({ value, tone }: { value: number; tone: "green" | "violet" }) {
  const cls =
    value <= 0
      ? "border-red-400/30 bg-red-500/10 text-red-300"
      : tone === "green"
        ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-300"
        : "border-violet-400/30 bg-violet-500/10 text-violet-300";
  return (
    <span className={`inline-flex rounded-md border px-2 py-0.5 font-mono text-xs ${cls}`}>
      {value.toLocaleString("pt-BR")}
    </span>
  );
}

function OtpPolicy({ value }: { value: string }) {
  const parts = value.split(" · ");
  return (
    <span className="whitespace-nowrap text-xs">
      {parts.map((part, i) => (
        <span key={i}>
          {i > 0 && <span className="text-zinc-600"> · </span>}
          <span className={part === "Ilimitado" ? "text-violet-300" : "text-emerald-300"}>{part}</span>
        </span>
      ))}
    </span>
  );
}

function Dash() {
  return <span className="text-zinc-600">—</span>;
}

function BuyButton({
  label,
  disabled,
  loading,
  onClick,
}: {
  label: string;
  disabled: boolean;
  loading: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1 text-xs font-medium text-zinc-200 transition hover:border-white/40 hover:bg-white hover:text-black disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-white/[0.04] disabled:hover:text-zinc-200"
    >
      {loading ? "..." : label}
    </button>
  );
}

function SortTh({
  label,
  active,
  dir,
  onClick,
  className = "",
}: {
  label: string;
  active: boolean;
  dir: 1 | -1;
  onClick: () => void;
  className?: string;
}) {
  return (
    <th className={`px-3 py-3 ${className}`}>
      <button
        type="button"
        onClick={onClick}
        className={`inline-flex items-center gap-1 transition hover:text-white ${active ? "text-white" : ""}`}
      >
        {label}
        <span className="flex flex-col text-[8px] leading-[7px]">
          <span className={active && dir === 1 ? "text-white" : "text-zinc-600"}>▲</span>
          <span className={active && dir === -1 ? "text-white" : "text-zinc-600"}>▼</span>
        </span>
      </button>
    </th>
  );
}

function RefreshIcon({ spinning }: { spinning: boolean }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className={spinning ? "animate-spin" : ""} aria-hidden>
      <path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v4h-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" />
      <path d="m20 20-3.5-3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function MailIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="3" y="5" width="18" height="14" rx="2" stroke="currentColor" strokeWidth="1.8" />
      <path d="m4 7 8 6 8-6" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function PhoneIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="7" y="3" width="10" height="18" rx="2" stroke="currentColor" strokeWidth="1.8" />
      <path d="M10 18h4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}
