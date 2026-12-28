import { prisma } from "./prisma";
import { creditWallet } from "./wallet";
import { cancelPhoneOrder, getPhoneOrder, nextPhoneCode, type ProviderPhoneOrder } from "./otpgmail-shop";

const OPEN = ["pending", "waiting", "received"];
const REFUNDED = ["cancelled", "expired", "failed"];

type ShopOrderRow = {
  id: string;
  userId: string;
  title: string;
  status: string;
  priceBrl: number;
  providerOrderId: string | null;
  payloadJson: string;
};

/**
 * Grava o estado do fornecedor no pedido e devolve o saldo do cliente
 * uma única vez quando o número termina sem código.
 */
export async function applyPhoneState(order: ShopOrderRow, remote: ProviderPhoneOrder) {
  const next = String(remote.status || order.status);
  const payloadJson = JSON.stringify(remote);

  if (REFUNDED.includes(next) && OPEN.includes(order.status)) {
    const claimed = await prisma.shopOrder.updateMany({
      where: { id: order.id, status: { in: OPEN } },
      data: { status: next, payloadJson },
    });
    if (claimed.count === 1) {
      await creditWallet({
        userId: order.userId,
        amount: order.priceBrl,
        type: "refund",
        description: `Reembolso — ${order.title}`,
        referenceId: order.id,
      });
    }
    return;
  }

  if (next !== order.status || payloadJson !== order.payloadJson) {
    // não sobrescreve um pedido que mudou desde a leitura (evita reembolso em dobro)
    await prisma.shopOrder.updateMany({
      where: { id: order.id, status: order.status },
      data: { status: next, payloadJson },
    });
  }
}

export async function syncOpenPhoneOrders(userId: string) {
  const open = await prisma.shopOrder.findMany({
    where: { userId, kind: "phone", status: { in: OPEN } },
    take: 20,
  });
  await Promise.all(
    open.map(async (order) => {
      if (!order.providerOrderId) return;
      try {
        const remote = await getPhoneOrder(order.providerOrderId);
        if (remote) await applyPhoneState(order, remote);
      } catch {
        // fornecedor fora — tenta no próximo ciclo
      }
    })
  );
}

/** Pede outro SMS no mesmo número (grátis no fornecedor, sem cobrança aqui). */
export async function requestNextPhoneCode(userId: string, orderId: string) {
  const order = await prisma.shopOrder.findFirst({
    where: { id: orderId, userId, kind: "phone" },
  });
  if (!order) return { error: "Pedido não encontrado", status: 404 };
  const payload = JSON.parse(order.payloadJson || "{}") as ProviderPhoneOrder;
  if (order.status !== "received" || !payload.canRequestNextCode) {
    return { error: "Este número não aceita outro código agora", status: 409 };
  }
  if (!order.providerOrderId) return { error: "Pedido sem número", status: 409 };

  const remote = await nextPhoneCode(order.providerOrderId);
  if (remote) await applyPhoneState(order, remote);
  return { ok: true };
}

export async function cancelUserPhoneOrder(userId: string, orderId: string) {
  const order = await prisma.shopOrder.findFirst({
    where: { id: orderId, userId, kind: "phone" },
  });
  if (!order) return { error: "Pedido não encontrado", status: 404 };
  if (!OPEN.includes(order.status) || order.status === "received") {
    return { error: "Este número não pode mais ser cancelado", status: 409 };
  }

  if (!order.providerOrderId || order.providerOrderId.startsWith("ph-demo-")) {
    await applyPhoneState(order, {
      ...(JSON.parse(order.payloadJson || "{}") as ProviderPhoneOrder),
      status: "cancelled",
    });
    return { ok: true };
  }

  const remote = await cancelPhoneOrder(order.providerOrderId);
  if (remote) await applyPhoneState(order, remote);
  return { ok: true, scheduled: remote?.status !== "cancelled" };
}

const PRIVATE_PAYLOAD_KEYS = ["id", "priceVnd", "refundVnd", "price", "cost", "costVnd", "balance", "provider_order_id"];

/** Payload do número sem custo do fornecedor nem ID interno. */
export function publicPhonePayload(payload: unknown) {
  const p = { ...((payload as Record<string, unknown>) || {}) };
  for (const k of PRIVATE_PAYLOAD_KEYS) delete p[k];
  return p;
}