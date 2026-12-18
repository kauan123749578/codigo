import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const [user, items] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: { notificationsReadAt: true },
    }),
    prisma.notification.findMany({
      where: { OR: [{ userId: session.user.id }, { userId: null }] },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { id: true, kind: true, title: true, body: true, createdAt: true },
    }),
  ]);

  const readAt = user?.notificationsReadAt?.getTime() ?? 0;
  return NextResponse.json({
    items: items.map((n) => ({
      ...n,
      createdAt: n.createdAt.toISOString(),
      unread: n.createdAt.getTime() > readAt,
    })),
  });
}

/** Marca todas como lidas */
export async function POST() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }
  await prisma.user.update({
    where: { id: session.user.id },
    data: { notificationsReadAt: new Date() },
  });
  return NextResponse.json({ ok: true });
}
