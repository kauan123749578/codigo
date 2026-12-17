import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { cancelProviderOrder, OtpGmailError } from "@/lib/otpgmail";
import { creditWallet } from "@/lib/wallet";

type Params = { params: Promise<{ id: string }> };

export async function POST(_req: Request, { params }: Params) {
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

  const otp = JSON.parse(order.otpJson || "[]") as unknown[];
  if (order.status !== "waiting_code" || otp.length > 0) {
    return NextResponse.json(
      { error: "Pedido não pode ser cancelado" },
      { status: 400 }
    );
  }

  try {
    if (
      process.env.OTPGMAIL_API_KEY &&
      !order.providerOrderId.startsWith("demo_")
    ) {
      await cancelProviderOrder(order.providerOrderId);
    }

    const updated = await prisma.order.update({
      where: { id: order.id },
      data: { status: "cancelled", cancelledAt: new Date() },
    });

    await creditWallet({
      userId: session.user.id,
      amount: order.priceBrl,
      type: "refund",
      description: `Cancelamento — ${order.serviceName} (${order.email || "sem email"})`,
      referenceId: order.id,
    });

    return NextResponse.json({
      order: { ...updated, otp: [] },
    });
  } catch (e) {
    const msg =
      e instanceof OtpGmailError ? e.message : "Falha ao cancelar";
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
