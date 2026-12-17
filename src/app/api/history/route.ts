import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const [orders, shopOrders] = await Promise.all([
    prisma.order.findMany({
      where: { userId: session.user.id },
      orderBy: { createdAt: "desc" },
      take: 200,
      select: {
        id: true,
        serviceCode: true,
        serviceName: true,
        domain: true,
        email: true,
        status: true,
        priceBrl: true,
        createdAt: true,
        otpJson: true,
      },
    }),
    prisma.shopOrder.findMany({
      where: { userId: session.user.id },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        kind: true,
        title: true,
        status: true,
        quantity: true,
        priceBrl: true,
        createdAt: true,
      },
    }),
  ]);

  const items = [
    ...orders.map((order) => ({
      id: order.id,
      kind: "otp" as const,
      title: order.serviceName,
      serviceCode: order.serviceCode,
      detail: order.email || `@${order.domain}`,
      status: order.status,
      quantity: 1,
      priceBrl: order.priceBrl,
      createdAt: order.createdAt.toISOString(),
      hasCode: order.otpJson !== "[]",
    })),
    ...shopOrders.map((order) => ({
      id: order.id,
      kind: order.kind,
      title: order.title,
      serviceCode: order.kind,
      detail: order.quantity > 1 ? `${order.quantity} unidades` : "Compra avulsa",
      status: order.status,
      quantity: order.quantity,
      priceBrl: order.priceBrl,
      createdAt: order.createdAt.toISOString(),
      hasCode: false,
    })),
  ].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));

  return NextResponse.json({ items });
}
