import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hit, tooMany } from "@/lib/rate-limit";

const schema = z.object({
  current: z.string().min(1),
  next: z.string().min(8).max(128),
});

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }
  const limit = hit(`pwd:${session.user.id}`, 5, 15 * 60_000);
  if (!limit.ok) return tooMany(limit.retryAfterSec);
  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "A nova senha precisa ter no mínimo 8 caracteres" }, { status: 400 });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { passwordHash: true },
  });
  if (!user || !(await bcrypt.compare(parsed.data.current, user.passwordHash))) {
    return NextResponse.json({ error: "Senha atual incorreta" }, { status: 400 });
  }

  const passwordHash = await bcrypt.hash(parsed.data.next, 12);
  await prisma.$transaction([
    prisma.user.update({ where: { id: session.user.id }, data: { passwordHash } }),
    // quem tinha uma chave de API antiga perde o acesso junto com a senha antiga
    prisma.apiKey.updateMany({
      where: { userId: session.user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  ]);
  return NextResponse.json({ ok: true });
}
