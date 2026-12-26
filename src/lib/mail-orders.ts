import type { Order, Prisma } from "@prisma/client";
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
    listening: Boolean(remote.listening),
    listenUntil: remote.listenUntil ? new Date(remote.listenUntil * 1000) : null,
    nextCodeBlocked: Boolean(remote.nextCodeBlocked),
    nextCodeBlockReason: remote.nextCodeBlockReason ?? null,
  };

  if (remote.status === "cancelled" && otp.length === 0 && order.status === "waiting_code") {
    const claimed = await prisma.order.updateMany({
      where: { id: order.id, status: "waiting_code", otpJson: "[]" },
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

  // Só grava se o pedido não mudou desde a leitura: uma consulta atrasada não pode
  // reabrir um pedido já reembolsado (e gerar um segundo reembolso).
  await prisma.order.updateMany({
    where: { id: order.id, status: order.status, otpJson: order.otpJson },
    data,
  });
  return (await prisma.order.findUnique({ where: { id: order.id } })) ?? order;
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

/** Já recebeu código e a caixa ainda aceita mais (dentro do período do aluguel). */
export function acceptsMoreCodes(order: Pick<Order, "status" | "nextCodeBlocked" | "rentExpiresAt">) {
  return (
    order.status === "completed" &&
    !order.nextCodeBlocked &&
    !!order.rentExpiresAt &&
    order.rentExpiresAt.getTime() > Date.now()
  );
}

/** Pedido que ainda precisa ser sincronizado com o fornecedor. */
export function isOpenMailOrder(order: Pick<Order, "status" | "nextCodeBlocked" | "rentExpiresAt">) {
  return order.status === "waiting_code" || acceptsMoreCodes(order);
}

export function openMailOrdersWhere(): Prisma.OrderWhereInput {
  return {
    NOT: { providerOrderId: { startsWith: "demo_" } },
    OR: [
      { status: "waiting_code" },
      { status: "completed", nextCodeBlocked: false, rentExpiresAt: { gt: new Date() } },
    ],
  };
}

const BLOCK_REASON: Record<string, string> = {
  email_banned: "E-mail bloqueado pelo serviço",
  activation_gone: "Caixa encerrada pelo fornecedor",
  hard_expired: "Período de códigos encerrado",
  max_codes: "Limite de códigos atingido",
};

/** Pedido no formato do painel — sem custo do fornecedor nem IDs internos. */
export function publicMailOrder(order: Order) {
  const otp = parseOtp(order.otpJson);
  return {
    id: order.id,
    serviceCode: order.serviceCode,
    serviceName: order.serviceName,
    domain: order.domain,
    email: order.email,
    status: order.status,
    otp,
    priceBrl: order.priceBrl,
    warehouse: order.warehouse,
    codeDeadlineAt: order.codeDeadlineAt?.toISOString() ?? null,
    rentExpiresAt: order.rentExpiresAt?.toISOString() ?? null,
    listening: order.listening,
    listenUntil: order.listenUntil?.toISOString() ?? null,
    acceptsMoreCodes: acceptsMoreCodes(order),
    blockReason: order.nextCodeBlockReason ? BLOCK_REASON[order.nextCodeBlockReason] || null : null,
    createdAt: order.createdAt.toISOString(),
  };
}

function parseOtp(json: string): Array<{ code: string; receivedAt: number }> {
  try {
    const v = JSON.parse(json || "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}