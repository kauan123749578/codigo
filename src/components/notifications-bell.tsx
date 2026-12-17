"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ServiceIcon } from "@/lib/service-icons";
import {
  STOCK_FEED_EVENT,
  clearFeed,
  defaultPrefs,
  ensureServiceWorker,
  loadFeed,
  loadPrefs,
  requestPhonePermission,
  savePrefs,
  showStockNotification,
  type StockAlertItem,
  type StockWatchPrefs,
} from "@/lib/stock-notifications";

type CatalogWarehouse = {
  id: number;
  domain: "gmail.com" | "icloud.com";
  stock: number;
  isDefault?: boolean;
};

type CatalogService = {
  code: string;
  name: string;
  gmail: { stock: number };
  icloud: { stock: number } | null;
  warehouses?: CatalogWarehouse[];
};

function relativeTime(at: number) {
  const s = Math.max(0, Math.floor((Date.now() - at) / 1000));
  if (s < 60) return "agora";
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 86400) return `${Math.floor(s / 3600)} h`;
  return `${Math.floor(s / 86400)} d`;
}

export function NotificationsBell() {
  const [open, setOpen] = useState(false);
  const [prefs, setPrefs] = useState<StockWatchPrefs>(defaultPrefs);
  const [feed, setFeed] = useState<StockAlertItem[]>([]);
  const [services, setServices] = useState<CatalogService[]>([]);
  const [permission, setPermission] = useState<NotificationPermission>("default");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");
  const panelRef = useRef<HTMLDivElement>(null);

  const unread = feed.length;

  const refresh = useCallback(() => {
    setPrefs(loadPrefs());
    setFeed(loadFeed());
    if (typeof window !== "undefined" && "Notification" in window) {
      setPermission(Notification.permission);
    }
  }, []);

  useEffect(() => {
    refresh();
    void ensureServiceWorker();
    const onFeed = () => refresh();
    window.addEventListener(STOCK_FEED_EVENT, onFeed);
    return () => window.removeEventListener(STOCK_FEED_EVENT, onFeed);
  }, [refresh]);

  useEffect(() => {
    if (!open) return;
    fetch("/api/services")
      .then((r) => r.json())
      .then((d) => setServices(d.services || []))
      .catch(() => {});
  }, [open]);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (!panelRef.current?.contains(e.target as Node)) setOpen(false);
    }
    if (open) document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const watchedSet = useMemo(() => new Set(prefs.services), [prefs.services]);

  async function enablePhone() {
    setBusy(true);
    setToast("");
    try {
      const perm = await requestPhonePermission();
      setPermission(perm);
      if (perm !== "granted") {
        setToast("Permissão negada. Ative nas configurações do navegador.");
        return;
      }
      const next = { ...prefs, enabled: true };
      savePrefs(next);
      setPrefs(next);
      setToast("Pronto — o celular vai receber alertas de estoque.");
    } finally {
      setBusy(false);
    }
  }

  function disablePhone() {
    const next = { ...prefs, enabled: false };
    savePrefs(next);
    setPrefs(next);
  }

  function toggleService(code: string) {
    let nextCodes: string[];
    if (prefs.services.length === 0) {
      nextCodes = services.map((s) => s.code).filter((c) => c !== code);
    } else if (watchedSet.has(code)) {
      nextCodes = prefs.services.filter((c) => c !== code);
    } else {
      nextCodes = [...prefs.services, code];
    }
    if (services.length > 0 && nextCodes.length === services.length) {
      nextCodes = [];
    }
    const next = { ...prefs, services: nextCodes };
    savePrefs(next);
    setPrefs(next);
  }

  function watchAll() {
    const next = { ...prefs, services: [] };
    savePrefs(next);
    setPrefs(next);
  }

  async function testNotify() {
    setBusy(true);
    try {
      const perm = await requestPhonePermission();
      setPermission(perm);
      if (perm !== "granted") {
        setToast("Permita notificações para testar no celular.");
        return;
      }
      const sample = services[0] || { code: "ig", name: "Instagram", gmail: { stock: 12000 }, icloud: null };
      const alert: StockAlertItem = {
        id: `test-${Date.now()}`,
        code: sample.code,
        name: sample.name,
        domain: "gmail.com",
        previous: Math.max(0, sample.gmail.stock - 240),
        current: sample.gmail.stock,
        at: Date.now(),
      };
      const { pushFeed } = await import("@/lib/stock-notifications");
      pushFeed(alert);
      await showStockNotification(alert);
      setToast("Notificação enviada — confira a barra do celular.");
      refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative" ref={panelRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-zinc-300 backdrop-blur-xl transition hover:border-zinc-400/40 hover:text-white sm:h-11 sm:w-11"
        aria-label="Notificações de estoque"
        aria-expanded={open}
      >
        <BellIcon />
        {prefs.enabled && (
          <span className="absolute top-2 right-2 h-2 w-2 rounded-full bg-zinc-400 shadow-[0_0_10px_rgba(255,255,255,0.2)]" />
        )}
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-zinc-500 px-1 text-[9px] font-bold text-white shadow-[0_0_12px_rgba(255,255,255,0.15)]">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="mf-notif-in absolute right-0 top-[calc(100%+0.5rem)] z-50 w-[min(92vw,22rem)] overflow-hidden rounded-2xl border border-white/15 bg-[#0d0e16]/95 shadow-[0_24px_60px_rgba(0,0,0,0.55)] backdrop-blur-2xl">
          <div className="border-b border-white/10 px-4 py-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-white">Estoque no celular</p>
                <p className="mt-0.5 text-[11px] text-zinc-400">
                  Avisa quando o estoque de cada serviço mudar
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg px-2 py-1 text-xs text-zinc-500 hover:text-white"
              >
                Fechar
              </button>
            </div>

            {/* Preview estilo notificação do celular */}
            <div className="mt-3 rounded-xl border border-zinc-400/25 bg-gradient-to-br from-zinc-500/15 to-zinc-500/10 p-3 shadow-[0_0_28px_rgba(255,255,255,0.2)]">
              <div className="flex items-center gap-2 text-[10px] font-medium uppercase tracking-wider text-zinc-300/80">
                <span className="h-1.5 w-1.5 rounded-full bg-zinc-400" />
                Preview no celular
              </div>
              <p className="mt-1.5 text-xs font-semibold text-white">Instagram · estoque atualizado</p>
              <p className="mt-0.5 text-[11px] text-zinc-400">
                gmail.com agora com 12.240 (+240)
              </p>
            </div>

            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              {prefs.enabled && permission === "granted" ? (
                <button
                  type="button"
                  onClick={disablePhone}
                  className="flex-1 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs font-semibold text-zinc-200 hover:border-white/25"
                >
                  Pausar alertas
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={enablePhone}
                  className="flex-1 rounded-xl bg-gradient-to-br from-white to-zinc-300 px-3 py-2 text-xs font-semibold text-black shadow-[0_0_20px_rgba(255,255,255,0.12)] disabled:opacity-50"
                >
                  Ativar no celular
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={testNotify}
                className="rounded-xl border border-zinc-400/30 bg-zinc-500/10 px-3 py-2 text-xs font-semibold text-zinc-200 hover:border-zinc-300/50 disabled:opacity-50"
              >
                Testar
              </button>
            </div>
            {toast && <p className="mt-2 text-[11px] text-emerald-300">{toast}</p>}
            {permission === "denied" && (
              <p className="mt-2 text-[11px] text-amber-300/90">
                Notificações bloqueadas neste dispositivo. Libere em Configurações → site.
              </p>
            )}
          </div>

          <div className="max-h-[40vh] overflow-y-auto px-3 py-3">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                Serviços
              </p>
              <button
                type="button"
                onClick={watchAll}
                className="text-[10px] text-zinc-300 hover:text-zinc-200"
              >
                Todos
              </button>
            </div>
            <div className="flex flex-col gap-1.5">
              {services.length === 0 && (
                <p className="py-2 text-center text-[11px] text-zinc-500">Carregando serviços…</p>
              )}
              {services.map((s) => {
                const on = prefs.services.length === 0 || watchedSet.has(s.code);
                const warehouses = s.warehouses || [];
                const gmailWh = warehouses.filter((w) => w.domain === "gmail.com");
                const icloudWh = warehouses.filter((w) => w.domain === "icloud.com");
                return (
                  <div
                    key={s.code}
                    className={`rounded-xl border px-2.5 py-2.5 transition ${
                      on
                        ? "border-zinc-400/35 bg-zinc-500/10 shadow-[0_0_16px_rgba(255,255,255,0.2)]"
                        : "border-white/8 bg-white/[0.03] opacity-70"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleService(s.code)}
                      className="flex w-full items-center gap-2.5 text-left"
                    >
                      <ServiceIcon code={s.code} name={s.name} size={22} className="h-9 w-9 rounded-xl" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-white">{s.name}</p>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          <span className="inline-flex items-center gap-1 rounded-md border border-red-400/25 bg-red-500/10 px-1.5 py-0.5 text-[10px] font-medium text-red-200">
                            Gmail {s.gmail.stock.toLocaleString("pt-BR")}
                          </span>
                          {s.icloud ? (
                            <span className="inline-flex items-center gap-1 rounded-md border border-zinc-400/25 bg-zinc-500/10 px-1.5 py-0.5 text-[10px] font-medium text-zinc-200">
                              iCloud {s.icloud.stock.toLocaleString("pt-BR")}
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-md border border-white/10 bg-white/[0.03] px-1.5 py-0.5 text-[10px] text-zinc-500">
                              iCloud —
                            </span>
                          )}
                        </div>
                      </div>
                      <span
                        className={`h-5 w-9 shrink-0 rounded-full border transition ${
                          on ? "border-zinc-400/50 bg-zinc-500/40" : "border-white/15 bg-white/5"
                        }`}
                      >
                        <span
                          className={`mt-0.5 block h-3.5 w-3.5 rounded-full bg-white transition ${
                            on ? "ml-4" : "ml-0.5"
                          }`}
                        />
                      </span>
                    </button>

                    {warehouses.length > 0 && (
                      <div className="mt-2 border-t border-white/[0.06] pt-2">
                        <p className="mb-1.5 text-[9px] font-semibold uppercase tracking-wider text-zinc-500">
                          Armazéns
                        </p>
                        <div className="flex flex-col gap-1">
                          {gmailWh.map((w) => (
                            <div
                              key={`g-${w.id}`}
                              className="flex items-center justify-between gap-2 rounded-lg bg-black/20 px-2 py-1"
                            >
                              <span className="text-[10px] text-zinc-400">
                                #{w.id}
                                {w.isDefault ? " · padrão" : ""} · Gmail
                              </span>
                              <span className="font-mono text-[10px] font-semibold text-zinc-200">
                                {w.stock.toLocaleString("pt-BR")}
                              </span>
                            </div>
                          ))}
                          {icloudWh.map((w) => (
                            <div
                              key={`i-${w.id}`}
                              className="flex items-center justify-between gap-2 rounded-lg bg-black/20 px-2 py-1"
                            >
                              <span className="text-[10px] text-zinc-400">
                                #{w.id}
                                {w.isDefault ? " · padrão" : ""} · iCloud
                              </span>
                              <span className="font-mono text-[10px] font-semibold text-zinc-200">
                                {w.stock.toLocaleString("pt-BR")}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="mt-4 mb-1 flex items-center justify-between">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                Últimos alertas
              </p>
              {feed.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    clearFeed();
                    setFeed([]);
                  }}
                  className="text-[10px] text-zinc-500 hover:text-zinc-300"
                >
                  Limpar
                </button>
              )}
            </div>
            {feed.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/10 px-3 py-4 text-center text-[11px] text-zinc-500">
                Sem alertas ainda. Ative no celular e aguarde reposição de estoque.
              </p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {feed.slice(0, 8).map((a, i) => {
                  const delta = a.current - a.previous;
                  return (
                    <li
                      key={a.id}
                      className="mf-notif-in flex items-center gap-2 rounded-xl border border-white/8 bg-white/[0.04] px-2.5 py-2"
                      style={{ animationDelay: `${i * 40}ms` }}
                    >
                      <ServiceIcon code={a.code} name={a.name} size={26} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-medium text-white">{a.name}</p>
                        <p className="truncate text-[10px] text-zinc-500">
                          {a.domain} · {delta > 0 ? "+" : ""}
                          {delta.toLocaleString("pt-BR")} · {relativeTime(a.at)}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            <Link
              href="/app/comprar"
              onClick={() => setOpen(false)}
              className="mt-3 flex items-center justify-center rounded-xl border border-white/10 py-2 text-xs font-semibold text-zinc-300 hover:border-zinc-400/40 hover:text-zinc-200"
            >
              Ir para comprar →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

function BellIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M6.5 9.5a5.5 5.5 0 0 1 11 0c0 4 1.5 5.5 1.5 5.5H5s1.5-1.5 1.5-5.5Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path
        d="M10 18.5a2 2 0 0 0 4 0"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}
