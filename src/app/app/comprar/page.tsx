"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { formatBRL } from "@/lib/format";
import { ServiceIcon } from "@/lib/service-icons";
import { featuredRank } from "@/lib/featured-services";
import { ComprarFlowDecor } from "@/components/flow-connections";

type CatalogWarehouse = {
  id: number;
  domain: "gmail.com" | "icloud.com";
  stock: number;
  isDefault?: boolean;
};

type CatalogService = {
  code: string;
  name: string;
  gmail: {
    priceVnd: number;
    priceBrlCentavos: number;
    stock: number;
    available: boolean;
  };
  icloud: {
    priceVnd: number;
    priceBrlCentavos: number;
    stock: number;
    available: boolean;
  } | null;
  warehouses?: CatalogWarehouse[];
};

function brandGlow(_code: string) {
  return "hover:shadow-[0_0_28px_rgba(255,255,255,0.08)] hover:border-white/25";
}

export default function ComprarPage() {
  const router = useRouter();
  const [services, setServices] = useState<CatalogService[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [domain, setDomain] = useState<"gmail.com" | "icloud.com">("gmail.com");
  const [selected, setSelected] = useState<string | null>(null);
  const [buying, setBuying] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    fetch("/api/services")
      .then((r) => r.json())
      .then((d) => setServices(d.services || []))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    return services
      .filter((s) => {
        if (domain === "icloud.com" && !s.icloud) return false;
        if (!q) return true;
        return s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        const af = featuredRank(a.name);
        const bf = featuredRank(b.name);
        if (af !== bf) return af - bf;
        return 0;
      });
  }, [services, query, domain]);

  async function buy(code: string) {
    setBuying(true);
    setError("");
    setSuccess("");
    setSelected(code);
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
      setBuying(false);
    }
  }

  return (
    <div className="relative w-full space-y-6">
      <ComprarFlowDecor />

      <div className="relative animate-fade-up">
        <h1
          className="text-3xl font-semibold tracking-tight"
          style={{ fontFamily: "var(--font-syne), sans-serif" }}
        >
          Comprar códigos
        </h1>
        <p className="mt-1 text-zinc-400">
          Escolha o serviço e o tipo de caixa. Preços já convertidos em R$.
        </p>
      </div>

      <div className="relative flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center animate-fade-up-delay">
        <input
          className="mf-input rounded-full sm:max-w-sm"
          placeholder="Buscar serviços... (Spotify, Netflix, Steam…)"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="flex rounded-full border border-white/10 bg-white/[0.03] p-1 backdrop-blur">
          <button
            className={`flex-1 rounded-full px-4 py-2 text-sm transition sm:flex-none ${
              domain === "gmail.com"
                ? "bg-white text-[#09090b] shadow"
                : "text-zinc-400 hover:text-white"
            }`}
            onClick={() => setDomain("gmail.com")}
          >
            @gmail.com
          </button>
          <button
            className={`flex-1 rounded-full px-4 py-2 text-sm transition sm:flex-none ${
              domain === "icloud.com"
                ? "bg-white text-[#09090b] shadow"
                : "text-zinc-400 hover:text-white"
            }`}
            onClick={() => setDomain("icloud.com")}
          >
            @icloud.com
          </button>
        </div>
      </div>

      {error && (
        <div className="relative rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}
      {success && (
        <div className="relative rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
          {success}
        </div>
      )}

      {loading ? (
        <div className="relative text-zinc-500">Carregando serviços...</div>
      ) : (
        <div className="relative grid gap-4 sm:grid-cols-2 lg:grid-cols-3 animate-fade-up-delay-2">
          {filtered.map((s) => {
            const offer = domain === "icloud.com" ? s.icloud : s.gmail;
            if (!offer) return null;
            const isSelected = selected === s.code;
            const domainWh = (s.warehouses || []).filter((w) => w.domain === domain);
            return (
              <div
                key={s.code}
                className={`mf-glass p-4 transition duration-300 ${brandGlow(
                  s.code
                )} ${isSelected ? "mf-glass-lit border-white/30 shadow-[0_0_24px_rgba(255,255,255,0.08)]" : ""}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <ServiceIcon code={s.code} name={s.name} />
                    <div className="min-w-0">
                      <div className="truncate font-semibold">{s.name}</div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        <span className="rounded-md border border-white/15 bg-white/5 px-1.5 py-0.5 text-[10px] font-medium text-zinc-300">
                          Gmail {s.gmail.stock.toLocaleString("pt-BR")}
                        </span>
                        {s.icloud ? (
                          <span className="rounded-md border border-white/15 bg-white/5 px-1.5 py-0.5 text-[10px] font-medium text-zinc-300">
                            iCloud {s.icloud.stock.toLocaleString("pt-BR")}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-lg font-semibold tracking-tight">
                      {formatBRL(offer.priceBrlCentavos)}
                    </div>
                  </div>
                </div>

                {domainWh.length > 0 && (
                  <div className="mt-3 rounded-xl border border-white/8 bg-black/20 p-2">
                    <p className="mb-1.5 text-[9px] font-semibold uppercase tracking-wider text-zinc-500">
                      Armazéns · {domain === "icloud.com" ? "iCloud" : "Gmail"}
                    </p>
                    <div className="flex flex-col gap-1">
                      {domainWh.map((w, wi) => (
                        <div
                          key={`${s.code}-${w.id}-${w.domain}-${wi}`}
                          className="flex items-center justify-between gap-2 text-[11px]"
                        >
                          <span className="text-zinc-400">
                            #{w.id}
                            {w.isDefault ? " · padrão" : ""}
                          </span>
                          <span className="font-mono font-semibold text-zinc-200">
                            {w.stock.toLocaleString("pt-BR")}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <button
                  className="mt-4 flex w-full items-center justify-center rounded-xl bg-gradient-to-br from-white to-zinc-300 py-2.5 text-sm font-semibold text-black shadow-[0_8px_20px_rgba(0,0,0,0.35)] transition hover:scale-[1.02] hover:brightness-105 disabled:opacity-50"
                  disabled={!offer.available || buying}
                  onClick={() => buy(s.code)}
                >
                  {buying && selected === s.code
                    ? "Comprando..."
                    : offer.available
                      ? s.code === "fb"
                        ? "Comprar →"
                        : "Alugar agora"
                      : "Sem estoque"}
                </button>
              </div>
            );
          })}
          {filtered.length === 0 && (
            <div className="col-span-full text-zinc-500">Nenhum serviço encontrado.</div>
          )}
        </div>
      )}
    </div>
  );
}
