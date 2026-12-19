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
      take: 150,
      select: {
        id: true,
        serviceName: true,
        domain: true,
        status: true,
        priceBrl: true,
        createdAt: true,
        user: { select: { name: true, email: true } },
      },
    }),
    prisma.shopOrder.findMany({
      orderBy: { createdAt: "desc" },
      take: 80,
      select: {
        id: true,
        kind: true,
        title: true,
        status: true,
        quantity: true,
        priceBrl: true,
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
      detail: `@${order.domain}`,
      status: order.status,
      priceBrl: order.priceBrl,
      createdAt: order.createdAt.toISOString(),
      userName: order.user.name,
      userEmail: order.user.email,
    })),
    ...shopOrders.map((order) => ({
      id: order.id,
      kind: order.kind,
      title: order.title,
      detail: `${order.quantity} un.`,
      status: order.status,
      priceBrl: order.priceBrl,
      createdAt: order.createdAt.toISOString(),
      userName: order.user.name,
      userEmail: order.user.email,
    })),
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
