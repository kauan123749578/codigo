import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getPayment } from "@/lib/mercadopago";
import { creditWallet } from "@/lib/wallet";

type Params = { params: Promise<{ id: string }> };

async function markPaid(depositId: string, userId: string, amount: number, mpStatus: string) {
  return prisma.$transaction(async (tx) => {
    const current = await tx.deposit.findUnique({ where: { id: depositId } });
    if (!current || current.status === "paid") return current;

    const updated = await tx.deposit.update({
      where: { id: depositId },
      data: { status: "paid", mpStatus, paidAt: new Date() },
    });

    const wallet = await tx.wallet.update({
      where: { userId },
      data: { balance: { increment: amount } },
    });

    await tx.walletTransaction.create({
      data: {
        userId,
        type: "deposit",
        amount,
        balanceAfter: wallet.balance,
        description: "Depósito PIX confirmado",
        referenceId: depositId,
      },
    });

    return updated;
  });
}

export async function GET(_req: Request, { params }: Params) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const { id } = await params;
  let deposit = await prisma.deposit.findFirst({
    where: { id, userId: session.user.id },
  });
  if (!deposit) {
    return NextResponse.json({ error: "Depósito não encontrado" }, { status: 404 });
  }

  if (deposit.status === "pending" && deposit.mpPaymentId) {
    if (
      process.env.MERCADOPAGO_ACCESS_TOKEN &&
      !deposit.mpPaymentId.startsWith("mock_")
    ) {
      try {
        const payment = await getPayment(deposit.mpPaymentId);
        if (payment.status === "approved") {
          deposit = (await markPaid(
            deposit.id,
            session.user.id,
            deposit.amount,
            payment.status
          ))!;
        } else if (payment.status) {
          deposit = await prisma.deposit.update({
            where: { id: deposit.id },
            data: { mpStatus: payment.status },
          });
        }
      } catch {
        // keep pending
      }
    }
  }

  return NextResponse.json({ deposit });
}

/** Confirma depósito mock (dev) ou força sync */
export async function POST(_req: Request, { params }: Params) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const { id } = await params;
  const deposit = await prisma.deposit.findFirst({
    where: { id, userId: session.user.id },
  });
  if (!deposit) {
    return NextResponse.json({ error: "Depósito não encontrado" }, { status: 404 });
  }

  if (deposit.status === "paid") {
    return NextResponse.json({ deposit });
  }

  // Só permite confirmar mock sem MP token
  if (
    !process.env.MERCADOPAGO_ACCESS_TOKEN ||
    deposit.mpPaymentId?.startsWith("mock_")
  ) {
    const updated = await markPaid(
      deposit.id,
      session.user.id,
      deposit.amount,
      "approved"
    );
    return NextResponse.json({ deposit: updated });
  }

  return NextResponse.json(
    { error: "Aguarde a confirmação automática do PIX" },
    { status: 400 }
  );
}
