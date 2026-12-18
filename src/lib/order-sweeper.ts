import { prisma } from "./prisma";
import { getProviderOrdersStatus, hasProviderApiKey } from "./otpgmail";
import { getPhoneOrder } from "./otpgmail-shop";
import { applyMailOrderState } from "./mail-orders";
import { applyPhoneState } from "./phone-orders";

const INTERVAL_MS = 60_000;
const PHONE_OPEN = ["pending", "waiting", "received"];

/** Sincroniza pedidos abertos de todos os clientes (códigos e reembolsos). */
export async function sweepOpenOrders() {
  if (!hasProviderApiKey()) return;

  const mail = await prisma.order.findMany({
    where: { status: "waiting_code", NOT: { providerOrderId: { startsWith: "demo_" } } },
    orderBy: { createdAt: "asc" },
    take: 100,
  });
  if (mail.length > 0) {
    try {
      const remotes = await getProviderOrdersStatus(mail.map((o) => o.providerOrderId));
      const byId = new Map(remotes.map((r) => [r.orderId, r]));
      for (const order of mail) {
        const remote = byId.get(order.providerOrderId);
        if (remote) await applyMailOrderState(order, remote).catch(() => {});
      }
    } catch (e) {
      console.error("[sweeper] mail", e);
    }
  }

  const phones = await prisma.shopOrder.findMany({
    where: { kind: "phone", status: { in: PHONE_OPEN }, NOT: { providerOrderId: null } },
    orderBy: { updatedAt: "asc" },
    take: 20,
  });
  for (const order of phones) {
    if (!order.providerOrderId) continue;
    try {
      const remote = await getPhoneOrder(order.providerOrderId);
      if (remote) await applyPhoneState(order, remote);
      await prisma.shopOrder.update({ where: { id: order.id }, data: { updatedAt: new Date() } });
    } catch (e) {
      console.error("[sweeper] phone", order.id, e);
    }
  }
}

const globalForSweeper = globalThis as unknown as { orderSweeper?: NodeJS.Timeout };

export function startOrderSweeper() {
  if (globalForSweeper.orderSweeper) return;
  let running = false;
  globalForSweeper.orderSweeper = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await sweepOpenOrders();
    } catch (e) {
      console.error("[sweeper]", e);
    } finally {
      running = false;
    }
  }, INTERVAL_MS);
}
