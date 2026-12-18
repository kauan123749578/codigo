import { prisma } from "./prisma";
import { formatBRL } from "./format";

/** Credita o depósito uma única vez, mesmo com webhook e polling chegando juntos */
export async function markDepositPaid(depositId: string, gatewayStatus: string) {
  return prisma.$transaction(async (tx) => {
    const current = await tx.deposit.findUnique({ where: { id: depositId } });
    if (!current || current.status === "paid") return current;

    const claimed = await tx.deposit.updateMany({
      where: { id: depositId, status: { not: "paid" } },
      data: { status: "paid", mpStatus: gatewayStatus, paidAt: new Date() },
    });
    if (claimed.count === 0) return tx.deposit.findUnique({ where: { id: depositId } });

    const wallet = await tx.wallet.update({
      where: { userId: current.userId },
      data: { balance: { increment: current.amount } },
    });

    await tx.walletTransaction.create({
      data: {
        userId: current.userId,
        type: "deposit",
        amount: current.amount,
        balanceAfter: wallet.balance,
        description: "Depósito PIX confirmado",
        referenceId: depositId,
      },
    });

    await tx.notification.create({
      data: {
        userId: current.userId,
        kind: "system",
        title: "Recarga confirmada",
        body: `Recarga confirmada: +${formatBRL(current.amount)} adicionados ao seu saldo.`,
      },
    });

    return tx.deposit.findUnique({ where: { id: depositId } });
  });
}

export function serializeDeposit(deposit: {
  id: string;
  amount: number;
  status: string;
  mpPaymentId: string | null;
  pixQrCode: string | null;
  pixQrCodeBase64: string | null;
  pixCopyPaste: string | null;
}) {
  return {
    id: deposit.id,
    amount: deposit.amount,
    status: deposit.status,
    pixQrCode: deposit.pixQrCode,
    pixQrCodeBase64: deposit.pixQrCodeBase64,
    pixCopyPaste: deposit.pixCopyPaste,
    mock: Boolean(deposit.mpPaymentId?.startsWith("mock_")),
  };
}
