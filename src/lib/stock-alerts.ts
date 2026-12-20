import { prisma } from "./prisma";
import { hasProviderApiKey } from "./otpgmail";
import { getCatalogServices } from "./services-catalog";
import { hit } from "./rate-limit";
import { sendPush } from "./push";

const INTERVAL_MS = 2 * 60_000;
/** Abaixo disso o serviço conta como esgotado. */
const LOW_STOCK = 10;
/** A partir disso conta como reabastecido. */
const RESTOCK_MIN = 30;
const PER_SERVICE_COOLDOWN_MS = 6 * 60 * 60_000;
const BROADCAST_COOLDOWN_MS = 30 * 60_000;
const MAX_LINES = 6;

type Restock = { key: string; name: string; domain: string; stock: number };
type State = { last: Map<string, number>; pending: Map<string, Restock>; primed: boolean; timer?: NodeJS.Timeout };

const g = globalThis as unknown as { __stockAlerts?: State };
const state: State = (g.__stockAlerts ??= { last: new Map(), pending: new Map(), primed: false });

/** Compara o estoque atual com o anterior e avisa quando algo esgotado volta. */
export async function checkRestocks() {
  if (!hasProviderApiKey()) return;
  const services = await getCatalogServices();
  if (services.length === 0) return;

  for (const s of services) {
    const pairs: Array<[string, number]> = [["Gmail", s.gmail.stock]];
    if (s.icloud) pairs.push(["iCloud", s.icloud.stock]);
    for (const [domain, stock] of pairs) {
      const key = `${s.code}:${domain}`;
      const before = state.last.get(key);
      state.last.set(key, stock);
      if (!state.primed || before === undefined) continue;
      if (before < LOW_STOCK && stock >= RESTOCK_MIN) {
        if (hit(`stock:svc:${key}`, 1, PER_SERVICE_COOLDOWN_MS).ok) {
          state.pending.set(key, { key, name: s.name, domain, stock });
        }
      } else if (stock < LOW_STOCK) {
        state.pending.delete(key);
      }
    }
  }
  state.primed = true;

  if (state.pending.size === 0) return;
  if (!hit("stock:broadcast", 1, BROADCAST_COOLDOWN_MS).ok) return;

  const items = [...state.pending.values()]
    .map((r) => ({ ...r, stock: state.last.get(r.key) ?? r.stock }))
    .filter((r) => r.stock >= LOW_STOCK)
    .sort((a, b) => b.stock - a.stock);
  state.pending.clear();
  if (items.length === 0) return;

  const title =
    items.length === 1 ? `📦 Chegou estoque: ${items[0].name} (${items[0].domain})` : `📦 Chegou estoque de ${items.length} serviços`;
  const lines = items.slice(0, MAX_LINES).map((r) => `${r.name} (${r.domain}): ${r.stock.toLocaleString("pt-BR")} disponíveis`);
  if (items.length > MAX_LINES) lines.push(`+ ${items.length - MAX_LINES} outros serviços`);
  lines.push("Corra para alugar antes que acabe!");
  const body = lines.join("\n");

  await prisma.notification.create({ data: { userId: null, kind: "system", title, body } });

  const subscribers = await prisma.pushSubscription.findMany({ distinct: ["userId"], select: { userId: true } });
  await sendPush(
    subscribers.map((s) => s.userId),
    { title, body, url: "/app/alugar", tag: "stock" }
  ).catch((e) => console.error("[stock-alerts] push", e));
  console.log(`[stock-alerts] ${title}`);
}

export function startStockAlerts() {
  if (state.timer) return;
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      await checkRestocks();
    } catch (e) {
      console.error("[stock-alerts]", e);
    } finally {
      running = false;
    }
  };
  void run();
  state.timer = setInterval(run, INTERVAL_MS);
}
