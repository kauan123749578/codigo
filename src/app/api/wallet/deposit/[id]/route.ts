import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getTichuPix, hasTichuPay } from "@/lib/tichupay";
import { markDepositPaid, serializeDeposit } from "@/lib/deposits";
import { isProduction } from "@/lib/env";

type Params = { params: Promise<{ id: string }> };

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

  if (
    deposit.status === "pending" &&
    deposit.mpPaymentId &&
    !deposit.mpPaymentId.startsWith("mock_") &&
    hasTichuPay()
  ) {
    try {
      const pix = await getTichuPix(deposit.mpPaymentId);
      if (pix.status === "paid" && Math.round(pix.amountReais * 100) >= deposit.amount) {
        deposit = (await markDepositPaid(deposit.id, pix.status)) ?? deposit;
      } else if (pix.status === "expired" || pix.status === "cancelled") {
        deposit = await prisma.deposit.update({
          where: { id: deposit.id },
          data: { status: pix.status, mpStatus: pix.status },
        });
      } else if (pix.status !== deposit.mpStatus) {
        deposit = await prisma.deposit.update({
          where: { id: deposit.id },
          data: { mpStatus: pix.status },
        });
      }
    } catch {
      // mantém pendente; o webhook ainda pode confirmar
    }
  }

  return NextResponse.json({ deposit: serializeDeposit(deposit) });
}

/** Confirma depósito de teste quando não há TichuPay configurado */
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
    return NextResponse.json({ deposit: serializeDeposit(deposit) });
  }

  if (deposit.mpPaymentId?.startsWith("mock_") && !isProduction()) {
    const updated = await markDepositPaid(deposit.id, "paid");
    return NextResponse.json({ deposit: serializeDeposit(updated ?? deposit) });
  }

  return NextResponse.json(
    { error: "Aguarde a confirmação automática do PIX" },
    { status: 400 }
  );
}
