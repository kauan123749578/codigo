"use client";

import { useEffect, useRef } from "react";
import {
  loadPrefs,
  loadSnapshot,
  pushFeed,
  saveSnapshot,
  showStockNotification,
  stockKey,
  type StockAlertItem,
} from "@/lib/stock-notifications";

type CatalogService = {
  code: string;
  name: string;
  gmail: { stock: number };
  icloud: { stock: number } | null;
};

const POLL_MS = 30_000;

export function StockWatcher() {
  const primed = useRef(false);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    function schedule(ms = POLL_MS) {
      if (cancelled) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void tick(), ms);
    }

    async function tick() {
      if (cancelled) return;
      try {
        if (typeof document !== "undefined" && document.hidden) {
          schedule(POLL_MS);
          return;
        }

        const prefs = loadPrefs();
        if (!prefs.enabled) {
          // parado de verdade — só recheca prefs de vez em quando
          schedule(60_000);
          return;
        }

        const res = await fetch("/api/services", { cache: "no-store" });
        if (!res.ok) {
          schedule();
          return;
        }
        const data = (await res.json()) as { services?: CatalogService[] };
        const services = data.services || [];
        if (cancelled || services.length === 0) {
          schedule();
          return;
        }

        const prev = loadSnapshot();
        const next: Record<string, number> = { ...prev };
        const watched = new Set(prefs.services);
        const watchAll = watched.size === 0;

        for (const s of services) {
          const pairs: Array<{ domain: "gmail.com" | "icloud.com"; stock: number }> = [
            { domain: "gmail.com", stock: s.gmail.stock },
          ];
          if (s.icloud) pairs.push({ domain: "icloud.com", stock: s.icloud.stock });

          for (const p of pairs) {
            const key = stockKey(s.code, p.domain);
            const before = prev[key];
            next[key] = p.stock;

            if (!primed.current) continue;
            if (typeof before !== "number") continue;
            if (before === p.stock) continue;
            if (!watchAll && !watched.has(s.code)) continue;

            const alert: StockAlertItem = {
              id: `${key}-${Date.now()}`,
              code: s.code,
              name: s.name,
              domain: p.domain,
              previous: before,
              current: p.stock,
              at: Date.now(),
            };
            pushFeed(alert);
            void showStockNotification(alert);
          }
        }

        saveSnapshot(next);
        primed.current = true;
      } catch {
        // silencioso — rede offline / sessão
      }
      schedule();
    }

    function onVis() {
      if (!document.hidden) void tick();
    }

    document.addEventListener("visibilitychange", onVis);
    void tick();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  return null;
}
