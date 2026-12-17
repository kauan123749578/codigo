import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getProviderOrder } from "@/lib/otpgmail";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const { id } = await params;
  const order = await prisma.order.findFirst({
    where: { id, userId: session.user.id },
  });
  if (!order) {
    return NextResponse.json({ error: "Pedido não encontrado" }, { status: 404 });
  }

  // Atualiza status no fornecedor se ainda aguardando
  if (
    order.status === "waiting_code" &&
    process.env.OTPGMAIL_API_KEY &&
    !order.providerOrderId.startsWith("demo_")
  ) {
    try {
      const remote = await getProviderOrder(order.providerOrderId);
      const updated = await prisma.order.update({
        where: { id: order.id },
        data: {
          status: remote.status,
          email: remote.email || order.email,
          otpJson: JSON.stringify(remote.otp || []),
          codeDeadlineAt: remote.codeDeadlineAt
            ? new Date(remote.codeDeadlineAt * 1000)
            : order.codeDeadlineAt,
        },
      });
      return NextResponse.json({
        order: { ...updated, otp: JSON.parse(updated.otpJson || "[]") },
      });
    } catch {
      // devolve local se polling falhar
    }
  }

  // Demo: simula código após alguns segundos
  if (
    order.providerOrderId.startsWith("demo_") &&
    order.status === "waiting_code"
  ) {
    const age = Date.now() - order.createdAt.getTime();
    if (age > 8000) {
      const otp = [{ code: String(100000 + Math.floor(Math.random() * 900000)), receivedAt: Math.floor(Date.now() / 1000) }];
      const updated = await prisma.order.update({
        where: { id: order.id },
        data: { status: "completed", otpJson: JSON.stringify(otp) },
      });
      return NextResponse.json({
        order: { ...updated, otp },
      });
    }
  }

  return NextResponse.json({
    order: { ...order, otp: JSON.parse(order.otpJson || "[]") },
  });
}
