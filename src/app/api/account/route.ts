import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }
  const userId = session.user.id;

  const [user, gmailCount, otpOrders, phones] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { name: true, email: true, createdAt: true },
    }),
    prisma.order.count({ where: { userId } }),
    prisma.order.findMany({
      where: { userId, NOT: { otpJson: "[]" } },
      select: { otpJson: true },
    }),
    prisma.shopOrder.findMany({
      where: { userId, kind: "phone" },
      select: { payloadJson: true },
    }),
  ]);
  if (!user) return NextResponse.json({ error: "Conta não encontrada" }, { status: 404 });

  const emailCodes = otpOrders.reduce((n, o) => n + parseList(o.otpJson).length, 0);
  const smsCodes = phones.reduce((n, o) => {
    const p = parseObject(o.payloadJson) as { code?: string | null; codes?: string[] };
    return n + (p.codes?.length || (p.code ? 1 : 0));
  }, 0);

  return NextResponse.json({
    name: user.name,
    email: user.email,
    createdAt: user.createdAt.toISOString(),
    gmailCount,
    numberCount: phones.length,
    codeCount: emailCodes + smsCodes,
  });
}

const nameSchema = z.object({ name: z.string().trim().min(2).max(60) });

export async function PATCH(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }
  const parsed = nameSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "Nome deve ter de 2 a 60 caracteres" }, { status: 400 });
  }
  await prisma.user.update({ where: { id: session.user.id }, data: { name: parsed.data.name } });
  return NextResponse.json({ ok: true, name: parsed.data.name });
}

function parseList(json: string): unknown[] {
  try {
    const v = JSON.parse(json || "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

function parseObject(json: string): Record<string, unknown> {
  try {
    return JSON.parse(json || "{}") || {};
  } catch {
    return {};
  }
}
