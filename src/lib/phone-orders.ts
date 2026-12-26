import { prisma } from "./prisma";
import { creditWallet } from "./wallet";
import type { ProviderPhoneOrder } from "./otpgmail-shop";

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
