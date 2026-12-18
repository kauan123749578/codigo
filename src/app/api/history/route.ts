import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

type Otp = { code?: string };

function parseJson<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const [orders, shopOrders] = await Promise.all([
    prisma.order.findMany({
      where: { userId: session.user.id },
      orderBy: { createdAt: "desc" },
      take: 500,
      select: {
        id: true,
        serviceCode: true,
        serviceName: true,
        domain: true,
        email: true,
        status: true,
        priceBrl: true,
        warehouse: true,
        createdAt: true,
        otpJson: true,
      },
    }),
    prisma.shopOrder.findMany({
      where: { userId: session.user.id },
      orderBy: { createdAt: "desc" },
      take: 200,
      select: {
        id: true,
        kind: true,
        title: true,
        status: true,
        quantity: true,
        priceBrl: true,
        payloadJson: true,
        createdAt: true,
      },
    }),
  ]);

  const items = [
    ...orders.map((order) => {
      const otps = parseJson<Otp[]>(order.otpJson, []).filter((o) => o?.code);
      return {
        id: order.id,
        kind: "otp",
        title: order.serviceName,
        serviceCode: order.serviceCode,
        boxType: order.domain === "icloud.com" ? "iCloud" : "Gmail",
        warehouse: order.warehouse && order.warehouse !== 99 ? order.warehouse : null,
        target: order.email || `@${order.domain}`,
        lastCode: otps.length ? otps[otps.length - 1].code! : null,
        codeCount: otps.length,
        status: order.status,
        quantity: 1,
        priceBrl: order.priceBrl,
        createdAt: order.createdAt.toISOString(),
      };
    }),
    ...shopOrders.map((order) => {
      const payload = parseJson<unknown>(order.payloadJson, {});
      const first = (Array.isArray(payload) ? payload[0] : payload) as
        | { phone?: string; email?: string; code?: string | null }
        | undefined;
      return {
        id: order.id,
        kind: order.kind,
        title: order.title,
        serviceCode: order.kind,
        boxType: order.kind === "phone" ? "SMS" : order.kind === "lote" ? "Lote" : "Gmail",
        warehouse: null,
        target:
          first?.email ||
          first?.phone ||
          (order.quantity > 1 ? `${order.quantity} unidades` : "—"),
        lastCode: first?.code || null,
        codeCount: first?.code ? 1 : 0,
        status: order.status,
        quantity: order.quantity,
        priceBrl: order.priceBrl,
        createdAt: order.createdAt.toISOString(),
      };
    }),
  ].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));

  return NextResponse.json({ items });
}
