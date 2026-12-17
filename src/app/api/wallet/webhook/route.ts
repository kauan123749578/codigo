import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getPayment } from "@/lib/mercadopago";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const paymentId =
      body?.data?.id || body?.id || body?.resource?.split?.("/").pop();

    if (!paymentId) {
      return NextResponse.json({ ok: true });
    }

    if (!process.env.MERCADOPAGO_ACCESS_TOKEN) {
      return NextResponse.json({ ok: true });
    }

    const payment = await getPayment(String(paymentId));
    const externalRef = payment.external_reference;
    if (!externalRef) return NextResponse.json({ ok: true });

    const deposit = await prisma.deposit.findUnique({
      where: { id: externalRef },
    });
    if (!deposit || deposit.status === "paid") {
      return NextResponse.json({ ok: true });
    }

    if (payment.status === "approved") {
      await prisma.$transaction(async (tx) => {
        const current = await tx.deposit.findUnique({ where: { id: deposit.id } });
        if (!current || current.status === "paid") return;

        await tx.deposit.update({
          where: { id: deposit.id },
          data: {
            status: "paid",
            mpPaymentId: String(paymentId),
            mpStatus: payment.status,
            paidAt: new Date(),
          },
        });

        const wallet = await tx.wallet.update({
          where: { userId: deposit.userId },
          data: { balance: { increment: deposit.amount } },
        });

        await tx.walletTransaction.create({
          data: {
            userId: deposit.userId,
            type: "deposit",
            amount: deposit.amount,
            balanceAfter: wallet.balance,
            description: "Depósito PIX confirmado",
            referenceId: deposit.id,
          },
        });
      });
    } else if (payment.status) {
      await prisma.deposit.update({
        where: { id: deposit.id },
        data: {
          mpPaymentId: String(paymentId),
          mpStatus: payment.status,
        },
      });
    }

    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("webhook error", e);
    return NextResponse.json({ ok: true });
  }
}
