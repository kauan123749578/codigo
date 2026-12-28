"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatBRL } from "@/lib/format";
import { ServiceIcon } from "@/lib/service-icons";
import { IconCopyButton } from "@/components/icon-copy-button";
import { Picker } from "@/components/picker";

type PhoneService = {
  code: string;
  name: string;
  popular?: boolean;
  fromPriceBrlCentavos: number | null;
  countries: number | null;
};

type Country = {
  iso: string;
  name: string;
  virtual?: boolean;
  callingCode?: string;
  priceBrlCentavos: number;
  priceVnd: number;
  stock: number;
  rank?: string;
  lowStock?: boolean;
};

type Provider = {
  key: string;
  priceVnd: number;
  priceBrlCentavos: number;
  stock: number;
  rank?: string;
  lowStock?: boolean;
};

type PhonePayload = {
  phone?: string | null;
  code?: string | null;
  codes?: string[];
  status?: string;
  canCancel?: boolean;
  canRequestNextCode?: boolean;
  waitingNextCode?: boolean;
  service?: { code?: string; name?: string };
  country?: { iso?: string; name?: string; callingCode?: string };
  expiresAt?: number | null;
};

type PhoneOrder = {
  id: string;
  title: string;
  status: string;
  priceBrl: number;
  createdAt: string;
  payload: PhonePayload;
};

const OPEN = ["pending", "waiting", "received"];
const VISIBLE_OPTIONS = 4;
const NOTIFY_KEY = "zayon-sms-notify";

const regionNames =
  typeof Intl !== "undefined" && "DisplayNames" in Intl
    ? new Intl.DisplayNames(["pt-BR"], { type: "region" })
    : null;

function countryLabel(c: { iso?: string; name?: string; virtual?: boolean }) {
  const iso = (c.iso || "").replace(/-V$/, "");
  let name = c.name || iso;
  try {
    name = regionNames?.of(iso) || name;
  } catch {
    // ISO desconhecido
  }
  return c.virtual || c.iso?.endsWith("-V") ? `${name} (virtual)` : name;
}

function flag(iso?: string) {
  const code = (iso || "").replace(/-V$/, "").toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return "🌐";
  return String.fromCodePoint(...[...code].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65));
}

export default function SmsPage() {
  const [services, setServices] = useState<PhoneService[]>([]);
  const [orders, setOrders] = useState<PhoneOrder[]>([]);
  const [service, setService] = useState<PhoneService | null>(null);
  const [countries, setCountries] = useState<Country[]>([]);
  const [country, setCountry] = useState<Country | null>(null);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [option, setOption] = useState<string>("auto");
  const [showAllOptions, setShowAllOptions] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [serviceFilter, setServiceFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [notify, setNotify] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const seenCodes = useRef<Set<string>>(new Set());
  const ordersLoaded = useRef(false);

  const loadOrders = useCallback(
    () =>
      fetch("/api/phone?orders=1")
        .then((r) => r.json())
        .then((d) => setOrders(d.orders || [])),
    []
  );

  useEffect(() => {
    fetch("/api/phone")
      .then((r) => r.json())
      .then((d) => {
        const list: PhoneService[] = d.services || [];
        setServices(list);
        setOrders(d.orders || []);
        setService(list.find((s) => s.code === "ig") || list[0] || null);
        setNotify(localStorage.getItem(NOTIFY_KEY) === "1");
      });
  }, []);

  useEffect(() => {
    if (!service) return;
    let cancelled = false;
    fetch(`/api/phone?service=${encodeURIComponent(service.code)}`)
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        const list: Country[] = d.countries || [];
        setCountries(list);
        setCountry(list.find((c) => c.iso === "BR") || list[0] || null);
      });
    return () => {
      cancelled = true;
    };
  }, [service]);

  useEffect(() => {
    if (!service || !country) return;
    let cancelled = false;
    fetch(`/api/phone?service=${encodeURIComponent(service.code)}&country=${encodeURIComponent(country.iso)}`)
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        setProviders(d.providers || []);
        setOption("auto");
        setShowAllOptions(false);
      });
    return () => {
      cancelled = true;
    };
  }, [service, country]);

  const hasOpen = orders.some((o) => OPEN.includes(o.status));
  useEffect(() => {
    if (!hasOpen) return;
    const timer = setInterval(loadOrders, 5000);
    return () => clearInterval(timer);
  }, [hasOpen, loadOrders]);

  useEffect(() => {
    for (const o of orders) {
      const code = o.payload?.code;
      if (!code) continue;
      const key = `${o.id}:${code}`;
      if (seenCodes.current.has(key)) continue;
      seenCodes.current.add(key);
      if (ordersLoaded.current && notify && "Notification" in window && Notification.permission === "granted") {
        new Notification(`Código recebido: ${code}`, { body: o.title });
      }
    }
    if (orders.length > 0) ordersLoaded.current = true;
  }, [orders, notify]);

  async function toggleNotify() {
    if (!notify && "Notification" in window && Notification.permission !== "granted") {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") return;
    }
    const next = !notify;
    setNotify(next);
    localStorage.setItem(NOTIFY_KEY, next ? "1" : "0");
  }

  const selectedProvider = providers.find((p) => p.key === option) || null;
  const price = selectedProvider ? selectedProvider.priceBrlCentavos : country?.priceBrlCentavos ?? null;

  async function rent() {
    if (!service || !country) return;
    setBusy(true);
    setErr("");
    setMsg("");
    let ok = 0;
    let lastPhone: string | null = null;
    try {
      for (let i = 0; i < quantity; i++) {
        const res = await fetch("/api/phone", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            service: service.code,
            country: country.iso,
            provider: selectedProvider?.key,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setErr(data.error || "Falha");
          break;
        }
        ok++;
        lastPhone = data.order?.payload?.phone || lastPhone;
      }
      if (ok > 1) setMsg(`${ok} números alugados.`);
      else if (ok === 1) setMsg(lastPhone ? `Número alugado: ${lastPhone}` : "Buscando um número para você…");
      loadOrders();
    } finally {
      setBusy(false);
    }
  }

  async function cancel(id: string) {
    setErr("");
    setMsg("");
    const res = await fetch(`/api/phone/${id}/cancel`, { method: "POST" });
    const data = await res.json();
    if (!res.ok) setErr(data.error || "Falha ao cancelar");
    else setMsg(data.message || "Número cancelado — valor devolvido ao saldo.");
    loadOrders();
  }

  async function nextCode(id: string) {
    setErr("");
    setMsg("");
    const res = await fetch(`/api/phone/${id}/next`, { method: "POST" });
    const data = await res.json();
    if (!res.ok) setErr(data.error || "Falha ao pedir outro código");
    else setMsg("Pronto! Peça o novo SMS no app — o código aparece aqui em instantes.");
    loadOrders();
  }

  const orderServices = useMemo(
    () => [...new Map(orders.map((o) => [o.payload?.service?.name || o.title, o.payload?.service?.code])).keys()],
    [orders]
  );

  const visibleOrders = orders.filter((o) => {
    if (statusFilter === "open" && !OPEN.includes(o.status)) return false;
    if (statusFilter !== "all" && statusFilter !== "open" && o.status !== statusFilter) return false;
    if (serviceFilter !== "all" && (o.payload?.service?.name || o.title) !== serviceFilter) return false;
    const q = search.replace(/[\s+-]/g, "").toLowerCase();
    if (q && !`${o.payload?.phone || ""} ${o.id}`.replace(/[\s+-]/g, "").toLowerCase().includes(q)) return false;
    return true;
  });

  const shownProviders = showAllOptions ? providers : providers.slice(0, VISIBLE_OPTIONS);

  return (
    <div className="w-full space-y-5">
      <div className="animate-fade-up">
        <h1
          className="text-3xl font-semibold tracking-tight"
          style={{ fontFamily: "var(--font-syne), sans-serif" }}
        >
          Alugar número SMS
        </h1>
        <p className="mt-1 text-sm text-zinc-400">
          Números reais para receber códigos SMS OTP em qualquer app ou site — sem código, reembolso automático de 100%.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)] lg:items-start">
        <aside className="mf-panel space-y-4 p-4">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
            <PhoneIcon /> Dados do aluguel
          </h2>

          <Field label="Serviço" z={31}>
            <Picker
              value={service?.code || ""}
              placeholder="Escolha o serviço"
              searchPlaceholder="Buscar serviço…"
              items={services.map((s) => ({
                id: s.code,
                search: `${s.name} ${s.code}`,
                render: (
                  <span className="flex w-full items-center gap-2">
                    <ServiceIcon code={s.code} name={s.name} size={11} className="h-5 w-5 rounded-md" />
                    <span className="min-w-0 flex-1 truncate">{s.name}</span>
                    {s.fromPriceBrlCentavos != null && (
                      <span className="shrink-0 text-[11px] text-zinc-500">
                        a partir de <span className="text-violet-300">{formatBRL(s.fromPriceBrlCentavos)}</span>
                      </span>
                    )}
                  </span>
                ),
              }))}
              onChange={(code) => setService(services.find((s) => s.code === code) || null)}
            />
          </Field>

          <Field label="País" z={30}>
            <Picker
              value={country?.iso || ""}
              placeholder={countries.length ? "Escolha o país" : "Carregando…"}
              searchPlaceholder="Buscar país…"
              items={countries.map((c) => ({
                id: c.iso,
                search: `${countryLabel(c)} ${c.name} ${c.iso} ${c.callingCode}`,
                render: (
                  <span className="flex w-full items-center gap-2">
                    <span className="text-base leading-none">{flag(c.iso)}</span>
                    <span className="min-w-0 flex-1 truncate">{countryLabel(c)}</span>
                    <span className="shrink-0 text-[11px] text-zinc-500">+{c.callingCode}</span>
                    <span className="shrink-0 text-[11px] font-semibold text-violet-300">
                      {formatBRL(c.priceBrlCentavos)}
                    </span>
                  </span>
                ),
              }))}
              onChange={(iso) => setCountry(countries.find((c) => c.iso === iso) || null)}
            />
            {country && (
              <p className="mt-1.5 flex items-center gap-1.5 text-xs text-zinc-400">
                <span className={`h-1.5 w-1.5 rounded-full ${country.rank === "good" ? "bg-emerald-400" : "bg-amber-400"}`} />
                {country.rank === "good" ? "Bom" : "Razoável"} ·{" "}
                {country.lowStock ? "em estoque" : `${country.stock.toLocaleString("pt-BR")} números`}
              </p>
            )}
          </Field>

          {country && (
            <Field label="Opção">
              <div className="space-y-1.5">
                <OptionButton active={option === "auto"} onClick={() => setOption("auto")}>
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-semibold">Automático — número na hora</span>
                    <span className="shrink-0 font-semibold">{formatBRL(country.priceBrlCentavos)}</span>
                  </span>
                </OptionButton>
                {shownProviders.map((p, i) => (
                  <OptionButton key={p.key} active={option === p.key} onClick={() => setOption(p.key)}>
                    <span className="flex items-start justify-between gap-2">
                      <span>
                        Opção {i + 1} ·{" "}
                        {p.lowStock ? "Disponível · aguardar número" : `${p.stock.toLocaleString("pt-BR")} números`}
                      </span>
                      <span className="shrink-0 font-semibold">{formatBRL(p.priceBrlCentavos)}</span>
                    </span>
                  </OptionButton>
                ))}
                {providers.length > VISIBLE_OPTIONS && (
                  <button
                    type="button"
                    onClick={() => setShowAllOptions((v) => !v)}
                    className="text-[11px] text-violet-300 hover:text-violet-200"
                  >
                    {showAllOptions ? "Mostrar menos" : `+${providers.length - VISIBLE_OPTIONS} outras opções`}
                  </button>
                )}
              </div>
              <p className="mt-2 text-xs leading-relaxed text-zinc-400">
                Automático: se os números acabarem, o sistema tenta outra opção pelo mesmo preço ou mais barata.
              </p>
            </Field>
          )}

          <Field label="Quantidade">
            <div className="flex h-10 overflow-hidden rounded-lg border border-white/10 bg-white/[0.03]">
              <input
                type="number"
                min={1}
                max={10}
                value={quantity}
                onChange={(e) => setQuantity(Math.min(10, Math.max(1, Number(e.target.value) || 1)))}
                className="min-w-0 flex-1 bg-transparent px-3 text-sm text-white outline-none"
              />
              <span className="flex items-center border-l border-white/10 px-3 text-xs text-zinc-400">
                {quantity === 1 ? "número" : "números"}
              </span>
            </div>
          </Field>

          <div className="flex items-center justify-between rounded-xl border border-violet-400/20 bg-violet-500/[0.06] px-4 py-3">
            <span className="text-sm text-zinc-400">Total</span>
            <span className="text-lg font-semibold text-white">{price != null ? formatBRL(price * quantity) : "—"}</span>
          </div>

          <button
            type="button"
            disabled={busy || !country || price == null}
            onClick={rent}
            className="mf-btn mf-btn-primary h-11 w-full gap-2 rounded-xl text-sm"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
            </svg>
            {busy ? "Alugando…" : "Alugar agora"}
          </button>
          <ul className="list-disc space-y-1 rounded-lg border border-violet-400/15 bg-violet-500/[0.04] py-2.5 pl-7 pr-3 text-xs leading-relaxed text-zinc-400">
            <li>Sem código em 20 minutos, o sistema cancela sozinho e reembolsa 100%.</li>
            <li>Bom: recebimento de código acima de 50% · Razoável: acima de 35%</li>
          </ul>
          {msg && <p className="text-xs text-emerald-300">{msg}</p>}
          {err && <p className="text-xs text-red-300">{err}</p>}
        </aside>

        <section className="mf-panel overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-4">
            <h2 className="text-sm font-semibold text-white">Pedidos de números</h2>
            <button
              type="button"
              onClick={toggleNotify}
              className="inline-flex items-center gap-2 text-xs text-zinc-400 hover:text-white"
            >
              <BellIcon /> Avisar do código
              <span className={`h-5 w-9 rounded-full border transition ${notify ? "border-white/40 bg-white" : "border-white/15 bg-white/5"}`}>
                <span
                  className={`mt-[3px] block h-3 w-3 rounded-full transition ${notify ? "ml-[19px] bg-black" : "ml-[3px] bg-zinc-400"}`}
                />
              </span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 px-4 py-3 md:flex md:flex-wrap">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 min-w-0 rounded-lg border border-white/10 bg-[#0c0c0e] px-2.5 text-xs text-zinc-300"
            >
              <option value="all">Todos os status</option>
              <option value="open">Em aberto</option>
              <option value="received">Código recebido</option>
              <option value="completed">Concluído</option>
              <option value="cancelled">Cancelado</option>
              <option value="expired">Expirado</option>
            </select>
            <select
              value={serviceFilter}
              onChange={(e) => setServiceFilter(e.target.value)}
              className="h-9 min-w-0 rounded-lg border border-white/10 bg-[#0c0c0e] px-2.5 text-xs text-zinc-300 md:min-w-40"
            >
              <option value="all">Todos os serviços</option>
              {orderServices.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
            <div className="col-span-2 flex gap-2 md:min-w-48 md:flex-1">
              <input
                className="mf-input h-9 min-w-0 flex-1 py-1 text-xs"
                placeholder="Buscar por número ou ID do pedido"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <button
                type="button"
                onClick={loadOrders}
                title="Atualizar"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 text-zinc-400 hover:border-white/25 hover:text-white"
              >
                <RefreshIcon />
              </button>
            </div>
          </div>

          <div className="space-y-2.5 px-4 pb-4 md:hidden">
            {visibleOrders.length === 0 && (
              <div className="py-12 text-center text-sm text-zinc-500">
                <InboxIcon />
                {orders.length === 0 ? "Você ainda não alugou nenhum número." : "Nenhum pedido neste filtro."}
              </div>
            )}
            {visibleOrders.map((o) => {
              const p = o.payload || {};
              const svcName = o.title.split(" · ")[1] || p.service?.name || o.title;
              const canCancel = (o.status === "waiting" || o.status === "pending") && p.canCancel !== false;
              return (
                <div key={`m-${o.id}`} className="rounded-xl border border-white/10 bg-white/[0.02] p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <ServiceIcon code={p.service?.code || ""} name={svcName} size={11} className="h-5 w-5 rounded-md" />
                      <span className="truncate font-semibold text-white">{svcName}</span>
                      <span className="shrink-0 text-xs text-zinc-400">
                        {flag(p.country?.iso)} {p.country?.callingCode ? `+${p.country.callingCode}` : ""}
                      </span>
                    </div>
                    <StatusBadge status={o.status} />
                  </div>
                  <div className="mt-3 flex items-center gap-1">
                    {p.phone ? (
                      <>
                        <span className="font-mono text-[15px] text-zinc-100">{p.phone}</span>
                        <IconCopyButton value={p.phone} title="Copiar número" />
                      </>
                    ) : (
                      <span className="text-xs text-zinc-500">{o.status === "pending" ? "Buscando número…" : "—"}</span>
                    )}
                  </div>
                  <div className="mt-2.5 space-y-1.5 text-xs text-zinc-400">
                    <div className="flex items-center gap-1.5">
                      <span>Código:</span>
                      {p.code ? (
                        <>
                          <span className="rounded-md border border-violet-400/25 bg-violet-500/10 px-1.5 py-0.5 font-mono text-xs text-violet-200">
                            {p.code}
                          </span>
                          {(p.codes?.length || 0) > 1 && <span className="text-zinc-500">+{(p.codes?.length || 1) - 1}</span>}
                          <IconCopyButton value={p.code} title="Copiar código" />
                        </>
                      ) : OPEN.includes(o.status) ? (
                        <span className="inline-flex items-center gap-1.5 text-zinc-500">
                          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-400" /> Aguardando SMS
                        </span>
                      ) : (
                        <span className="text-zinc-600">—</span>
                      )}
                    </div>
                    <p>
                      {formatBRL(o.priceBrl)} ·{" "}
                      {new Date(o.createdAt).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
                    </p>
                  </div>
                  {canCancel ? (
                    <button
                      type="button"
                      onClick={() => cancel(o.id)}
                      className="mt-3 h-9 w-full rounded-lg border border-white/10 text-xs text-zinc-300 transition hover:border-red-400/40 hover:text-red-300"
                    >
                      Cancelar e reembolsar
                    </button>
                  ) : o.status === "received" && p.canRequestNextCode ? (
                    <button
                      type="button"
                      onClick={() => nextCode(o.id)}
                      className="mt-3 h-9 w-full rounded-lg border border-white/10 text-xs text-zinc-300 transition hover:border-violet-400/40 hover:text-violet-200"
                    >
                      Pedir outro código (grátis)
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>

          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[820px] text-sm">
              <thead>
                <tr className="border-y border-white/[0.06] bg-white/[0.02] text-left text-xs font-semibold text-zinc-400">
                  <th className="px-4 py-3">Hora</th>
                  <th className="px-3 py-3">Serviço</th>
                  <th className="px-3 py-3">País</th>
                  <th className="px-3 py-3">Número</th>
                  <th className="px-3 py-3">Código</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3 text-right">Preço</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {visibleOrders.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-4 py-14 text-center text-sm text-zinc-500">
                      <InboxIcon />
                      {orders.length === 0 ? "Você ainda não alugou nenhum número." : "Nenhum pedido neste filtro."}
                    </td>
                  </tr>
                )}
                {visibleOrders.map((o) => {
                  const p = o.payload || {};
                  const svcName = o.title.split(" · ")[1] || p.service?.name || o.title;
                  const canCancel = (o.status === "waiting" || o.status === "pending") && p.canCancel !== false;
                  return (
                    <tr key={o.id} className="transition hover:bg-white/[0.025]">
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-zinc-500">
                        {new Date(o.createdAt).toLocaleString("pt-BR", {
                          day: "2-digit",
                          month: "2-digit",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2">
                          <ServiceIcon code={p.service?.code || ""} name={svcName} size={11} className="h-5 w-5 rounded-md" />
                          <span className="max-w-[140px] truncate text-zinc-100">{svcName}</span>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-zinc-300">
                        <span className="mr-1.5">{flag(p.country?.iso)}</span>
                        {p.country ? countryLabel(p.country) : "—"}
                      </td>
                      <td className="px-3 py-3">
                        {p.phone ? (
                          <div className="flex items-center gap-1">
                            <span className="font-mono text-[13px] text-zinc-100">{p.phone}</span>
                            <IconCopyButton value={p.phone} title="Copiar número" />
                          </div>
                        ) : (
                          <span className="text-xs text-zinc-500">{o.status === "pending" ? "Buscando número…" : "—"}</span>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        {p.code ? (
                          <div className="flex items-center gap-1">
                            <span className="rounded-md border border-violet-400/25 bg-violet-500/10 px-1.5 py-0.5 font-mono text-xs text-violet-200">
                              {p.code}
                            </span>
                            <IconCopyButton value={p.code} title="Copiar código" />
                            {p.waitingNextCode && (
                              <span className="ml-1 inline-flex items-center gap-1 text-[11px] text-zinc-500">
                                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-400" /> novo código…
                              </span>
                            )}
                          </div>
                        ) : OPEN.includes(o.status) ? (
                          <span className="inline-flex items-center gap-1.5 text-xs text-zinc-500">
                            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-400" /> Aguardando SMS
                          </span>
                        ) : (
                          <span className="text-zinc-600">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <StatusBadge status={o.status} />
                      </td>
                      <td className="px-3 py-3 text-right font-medium text-white">{formatBRL(o.priceBrl)}</td>
                      <td className="px-4 py-3 text-right">
                        {canCancel ? (
                          <button
                            type="button"
                            onClick={() => cancel(o.id)}
                            className="rounded-lg border border-white/10 px-2.5 py-1 text-xs text-zinc-300 transition hover:border-red-400/40 hover:text-red-300"
                          >
                            Cancelar
                          </button>
                        ) : o.status === "received" && p.canRequestNextCode ? (
                          <button
                            type="button"
                            onClick={() => nextCode(o.id)}
                            className="whitespace-nowrap rounded-lg border border-white/10 px-2.5 py-1 text-xs text-zinc-300 transition hover:border-violet-400/40 hover:text-violet-200"
                          >
                            Outro código
                          </button>
                        ) : (
                          <span className="text-zinc-600">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}

function Field({ label, z, children }: { label: string; z?: number; children: React.ReactNode }) {
  return (
    <div style={z ? { zIndex: z } : undefined}>
      <p className="mb-1.5 text-xs font-medium text-zinc-400">{label}</p>
      {children}
    </div>
  );
}

function OptionButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`block w-full rounded-lg border px-2.5 py-2 text-left text-[13px] transition ${
        active
          ? "border-violet-400/60 bg-violet-500/10 text-violet-200"
          : "border-transparent bg-white/[0.04] text-zinc-300 hover:bg-white/[0.07]"
      }`}
    >
      {children}
    </button>
  );
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, [string, string]> = {
    pending: ["Buscando", "border-amber-400/30 bg-amber-500/10 text-amber-300"],
    waiting: ["Aguardando", "border-amber-400/30 bg-amber-500/10 text-amber-300"],
    received: ["Código recebido", "border-emerald-400/30 bg-emerald-500/10 text-emerald-300"],
    completed: ["Concluído", "border-emerald-400/30 bg-emerald-500/10 text-emerald-300"],
    cancelled: ["Cancelado · reembolsado", "border-zinc-500/30 bg-zinc-500/10 text-zinc-400"],
    expired: ["Expirado · reembolsado", "border-zinc-500/30 bg-zinc-500/10 text-zinc-400"],
    failed: ["Falhou · reembolsado", "border-red-400/30 bg-red-500/10 text-red-300"],
  };
  const [label, cls] = map[status] || [status, "border-white/10 text-zinc-300"];
  return <span className={`inline-flex whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-medium ${cls}`}>{label}</span>;
}

function PhoneIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className="text-violet-300" aria-hidden>
      <rect x="7" y="3" width="10" height="18" rx="2" stroke="currentColor" strokeWidth="1.8" />
      <path d="M10 18h4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function BellIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M6.5 9.5a5.5 5.5 0 0 1 11 0c0 4 1.5 5.5 1.5 5.5H5s1.5-1.5 1.5-5.5Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M10 18.5a2 2 0 0 0 4 0" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function RefreshIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v4h-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function InboxIcon() {
  return (
    <svg width="44" height="44" viewBox="0 0 24 24" fill="none" className="mx-auto mb-2 text-zinc-700" aria-hidden>
      <path d="M4 13h4l2 3h4l2-3h4v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-5Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M4 13 6.5 5h11L20 13" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  );
}
