import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPush, sendPush, vapidPublicKey } from "@/lib/push";
import { hit, tooMany } from "@/lib/rate-limit";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }
  const count = await prisma.pushSubscription.count({ where: { userId: session.user.id } });
  return NextResponse.json({ enabled: hasPush(), publicKey: vapidPublicKey(), devices: count });
}

const subSchema = z.object({
  endpoint: z.string().url().max(1000).startsWith("https://"),
  keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(8).max(100) }),
});

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }
  const limit = hit(`push:${session.user.id}`, 10, 10 * 60_000);
  if (!limit.ok) return tooMany(limit.retryAfterSec);
  if (!hasPush()) {
    return NextResponse.json({ error: "Notificações push não configuradas no servidor." }, { status: 503 });
  }

  const parsed = subSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Inscrição inválida" }, { status: 400 });
  }
  const { endpoint, keys } = parsed.data;
  const existing = await prisma.pushSubscription.findMany({
    where: { userId: session.user.id, NOT: { endpoint } },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  if (existing.length >= 10) {
    await prisma.pushSubscription.deleteMany({ where: { id: { in: existing.slice(9).map((s) => s.id) } } });
  }
  await prisma.pushSubscription.upsert({
    where: { endpoint },
    update: { userId: session.user.id, p256dh: keys.p256dh, auth: keys.auth },
    create: { userId: session.user.id, endpoint, p256dh: keys.p256dh, auth: keys.auth },
  });

  await sendPush([session.user.id], {
    title: "ZayonOTP",
    body: "Notificações ativadas neste aparelho ✅",
    url: "/app",
    tag: "push-test",
  });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }
  const { endpoint } = z.object({ endpoint: z.string().max(1000) }).parse(await req.json().catch(() => ({ endpoint: "" })));
  await prisma.pushSubscription.deleteMany({ where: { endpoint, userId: session.user.id } });
  return NextResponse.json({ ok: true });
}
