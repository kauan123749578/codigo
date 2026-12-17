export type StockWatchPrefs = {
  enabled: boolean;
  /** service codes the user wants alerts for; empty = all */
  services: string[];
};

export type StockAlertItem = {
  id: string;
  code: string;
  name: string;
  domain: "gmail.com" | "icloud.com";
  previous: number;
  current: number;
  at: number;
};

const PREFS_KEY = "mf-stock-notif-prefs";
const FEED_KEY = "mf-stock-notif-feed";
const SNAPSHOT_KEY = "mf-stock-snapshot";

export const STOCK_FEED_EVENT = "mf-stock-feed";

export function defaultPrefs(): StockWatchPrefs {
  return { enabled: false, services: [] };
}

export function loadPrefs(): StockWatchPrefs {
  if (typeof window === "undefined") return defaultPrefs();
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return defaultPrefs();
    const parsed = JSON.parse(raw) as StockWatchPrefs;
    return {
      enabled: Boolean(parsed.enabled),
      services: Array.isArray(parsed.services) ? parsed.services : [],
    };
  } catch {
    return defaultPrefs();
  }
}

export function savePrefs(prefs: StockWatchPrefs) {
  localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
}

export function loadFeed(): StockAlertItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(FEED_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as StockAlertItem[];
  } catch {
    return [];
  }
}

export function pushFeed(item: StockAlertItem) {
  const next = [item, ...loadFeed()].slice(0, 40);
  localStorage.setItem(FEED_KEY, JSON.stringify(next));
  window.dispatchEvent(new CustomEvent(STOCK_FEED_EVENT, { detail: item }));
  return next;
}

export function clearFeed() {
  localStorage.removeItem(FEED_KEY);
  window.dispatchEvent(new CustomEvent(STOCK_FEED_EVENT));
}

export type StockSnapshot = Record<string, number>;

export function loadSnapshot(): StockSnapshot {
  try {
    const raw = localStorage.getItem(SNAPSHOT_KEY);
    return raw ? (JSON.parse(raw) as StockSnapshot) : {};
  } catch {
    return {};
  }
}

export function saveSnapshot(snap: StockSnapshot) {
  localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(snap));
}

export function stockKey(code: string, domain: "gmail.com" | "icloud.com") {
  return `${code}:${domain}`;
}

export async function ensureServiceWorker() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return null;
  try {
    const reg = await navigator.serviceWorker.register("/sw.js");
    return reg;
  } catch {
    return null;
  }
}

export async function requestPhonePermission(): Promise<NotificationPermission> {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "denied";
  }
  await ensureServiceWorker();
  if (Notification.permission === "granted") return "granted";
  if (Notification.permission === "denied") return "denied";
  return Notification.requestPermission();
}

export async function showStockNotification(alert: StockAlertItem) {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;

  const delta = alert.current - alert.previous;
  const sign = delta > 0 ? "+" : "";
  const title = `${alert.name} · estoque atualizado`;
  const body = `${alert.domain} agora com ${alert.current.toLocaleString("pt-BR")} (${sign}${delta.toLocaleString("pt-BR")})`;

  const reg = await ensureServiceWorker();
  if (reg?.active) {
    reg.active.postMessage({
      type: "STOCK_NOTIFY",
      title,
      body,
      tag: `mf-stock-${alert.code}-${alert.domain}`,
      url: "/app/comprar",
    });
    return;
  }

  new Notification(title, {
    body,
    tag: `mf-stock-${alert.code}-${alert.domain}`,
    icon: "/favicon.ico",
  });
}
