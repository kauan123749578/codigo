import { NextResponse } from "next/server";
import { isStaff } from "@/lib/roles";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const session = await auth();
  if (!session?.user || !isStaff(session.user.role)) {
    return NextResponse.json({ error: "Acesso negado" }, { status: 403 });
  }

  const [users, orders, shopOrders, deposits] = await Promise.all([
    prisma.user.findMany({
      orderBy: { createdAt: "desc" },
      take: 200,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
        wallet: { select: { balance: true, reserved: true } },
        _count: { select: { orders: true, shopOrders: true, deposits: true } },
      },
    }),
    prisma.order.findMany({
      orderBy: { createdAt: "desc" },
      take: 400,
      select: {
        id: true,
        serviceCode: true,
        serviceName: true,
        domain: true,
        email: true,
        status: true,
        priceBrl: true,
        createdAt: true,
        user: { select: { name: true, email: true } },
      },
    }),
    prisma.shopOrder.findMany({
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
        user: { select: { name: true, email: true } },
      },
    }),
    prisma.deposit.aggregate({
      where: { status: "paid" },
      _sum: { amount: true },
      _count: true,
    }),
  ]);

  const sales = [
    ...orders.map((order) => ({
      id: order.id,
      kind: "otp",
      title: order.serviceName,
      serviceCode: order.serviceCode,
      detail: `@${order.domain}`,
      account: order.email,
      status: order.status,
      priceBrl: order.priceBrl,
      createdAt: order.createdAt.toISOString(),
      userName: order.user.name,
      userEmail: order.user.email,
    })),
    ...shopOrders.map((order) => {
      // só o número/serviço do SMS; o payload de lote pode ter senhas e não sai daqui
      const phone = order.kind === "phone" ? phoneInfo(order.payloadJson) : null;
      return {
        id: order.id,
        kind: order.kind,
        title: phone?.serviceName || order.title,
        serviceCode: phone?.serviceCode || "",
        detail: order.kind === "phone" ? phone?.country || "SMS" : `${order.quantity} un.`,
        account: phone?.phone || null,
        status: order.status,
        priceBrl: order.priceBrl,
        createdAt: order.createdAt.toISOString(),
        userName: order.user.name,
        userEmail: order.user.email,
      };
    }),
  ].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));

  const salesTotal = sales
    .filter((sale) => sale.status !== "cancelled")
    .reduce((sum, sale) => sum + sale.priceBrl, 0);

  return NextResponse.json({
    stats: {
      users: users.length,
      sales: sales.length,
      salesTotal,
      depositsPaid: deposits._count,
      depositsTotal: deposits._sum.amount ?? 0,
    },
    users: users.map((user) => ({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt.toISOString(),
      balance: user.wallet?.balance ?? 0,
      reserved: user.wallet?.reserved ?? 0,
      orders: user._count.orders + user._count.shopOrders,
      deposits: user._count.deposits,
    })),
    sales,
  });
}

const PHONE_SERVICE_NAMES: Record<string, string> = {
  tg: "Telegram",
  wa: "WhatsApp",
  dr: "OpenAI / ChatGPT",
  ig: "Instagram",
  fb: "Facebook",
  tt: "TikTok",
  go: "Google",
  dc: "Discord",
};

function phoneInfo(json: string) {
  try {
    const p = JSON.parse(json || "{}") as {
      phone?: string | null;
      service?: { code?: string; name?: string };
      country?: { name?: string; callingCode?: string };
    };
    const code = p.service?.code || "";
    const name = p.service?.name || "";
    return {
      phone: p.phone || null,
      serviceCode: code,
      serviceName: !name || name === code ? PHONE_SERVICE_NAMES[code] || name || code : name,
      country: p.country?.name ? `${p.country.name}${p.country.callingCode ? ` (+${p.country.callingCode})` : ""}` : "",
    };
  } catch {
    return null;
  }
}
