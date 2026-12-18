import type { Order } from "@prisma/client";
import { prisma } from "./prisma";
import { creditWallet } from "./wallet";
import type { ProviderOrder } from "./otpgmail";

/**
 * Grava o estado do fornecedor no pedido. Quando o fornecedor cancela sem
 * código (prazo de 25 min ou cancelamento), devolve o saldo do cliente uma
 * única vez — a troca de status é feita com updateMany condicional para que
 * duas sincronizações simultâneas não reembolsem duas vezes.
 */
export async function applyMailOrderState(order: Order, remote: ProviderOrder): Promise<Order> {
  const otp = remote.otp || [];
  const data = {
    status: remote.status || order.status,
    email: remote.email || order.email,
    otpJson: JSON.stringify(otp),
    codeDeadlineAt: remote.codeDeadlineAt ? new Date(remote.codeDeadlineAt * 1000) : order.codeDeadlineAt,
    rentExpiresAt: remote.rentExpiresAt ? new Date(remote.rentExpiresAt * 1000) : order.rentExpiresAt,
  };

  if (remote.status === "cancelled" && otp.length === 0 && order.status === "waiting_code") {
    const claimed = await prisma.order.updateMany({
      where: { id: order.id, status: "waiting_code" },
      data: { ...data, cancelledAt: new Date() },
    });
    if (claimed.count === 1) {
      await creditWallet({
        userId: order.userId,
        amount: order.priceBrl,
        type: "refund",
        description: `Reembolso automático — ${order.serviceName} sem código (${order.email || "sem e-mail"})`,
        referenceId: order.id,
      });
    }
    return (await prisma.order.findUnique({ where: { id: order.id } })) ?? order;
  }

  return prisma.order.update({ where: { id: order.id }, data });
}

/**
 * Marca o pedido como cancelado e reembolsa, só se ainda estiver aguardando
 * código. Retorna false se outro processo já finalizou o pedido.
 */
export async function cancelAndRefundMailOrder(order: Order): Promise<boolean> {
  const claimed = await prisma.order.updateMany({
    where: { id: order.id, status: "waiting_code", otpJson: "[]" },
    data: { status: "cancelled", cancelledAt: new Date() },
  });
  if (claimed.count !== 1) return false;
  await creditWallet({
    userId: order.userId,
    amount: order.priceBrl,
    type: "refund",
    description: `Cancelamento — ${order.serviceName} (${order.email || "sem e-mail"})`,
    referenceId: order.id,
  });
  return true;
}
