import { prisma } from "./prisma";

export async function creditWallet(params: {
  userId: string;
  amount: number;
  type: string;
  description: string;
  referenceId?: string;
}) {
  if (params.amount <= 0) throw new Error("Valor de crédito inválido");

  return prisma.$transaction(async (tx) => {
    const wallet = await tx.wallet.findUnique({ where: { userId: params.userId } });
    if (!wallet) throw new Error("Carteira não encontrada");

    const updated = await tx.wallet.update({
      where: { userId: params.userId },
      data: { balance: { increment: params.amount } },
    });

    await tx.walletTransaction.create({
      data: {
        userId: params.userId,
        type: params.type,
        amount: params.amount,
        balanceAfter: updated.balance,
        description: params.description,
        referenceId: params.referenceId,
      },
    });

    return updated;
  });
}

export async function debitWallet(params: {
  userId: string;
  amount: number;
  type: string;
  description: string;
  referenceId?: string;
}) {
  if (params.amount <= 0) throw new Error("Valor de débito inválido");

  return prisma.$transaction(async (tx) => {
    // débito condicional e atômico: compras simultâneas não deixam o saldo negativo
    const claimed = await tx.wallet.updateMany({
      where: { userId: params.userId, balance: { gte: params.amount } },
      data: { balance: { decrement: params.amount } },
    });
    if (claimed.count === 0) {
      const exists = await tx.wallet.findUnique({ where: { userId: params.userId }, select: { id: true } });
      throw new Error(exists ? "Saldo insuficiente" : "Carteira não encontrada");
    }
    const updated = await tx.wallet.findUniqueOrThrow({ where: { userId: params.userId } });

    await tx.walletTransaction.create({
      data: {
        userId: params.userId,
        type: params.type,
        amount: -params.amount,
        balanceAfter: updated.balance,
        description: params.description,
        referenceId: params.referenceId,
      },
    });

    return updated;
  });
}
