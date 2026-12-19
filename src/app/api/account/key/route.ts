import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { createApiKey, decryptApiKey } from "@/lib/api-keys";

const NAME = "Principal";

async function currentKey(userId: string) {
  const keys = await prisma.apiKey.findMany({
    where: { userId, revokedAt: null },
    orderBy: { createdAt: "desc" },
  });
  return keys.find((k) => k.keyEncrypted) ?? keys[0] ?? null;
}

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const key = await currentKey(session.user.id);
  if (!key) {
    const { key: created, raw } = await createApiKey(session.user.id, NAME);
    return NextResponse.json({ prefix: created.keyPrefix, key: raw });
  }
  return NextResponse.json({ prefix: key.keyPrefix, key: decryptApiKey(key.keyEncrypted) });
}

/** Gera uma chave nova e revoga a que estava sendo exibida. */
export async function POST() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const old = await currentKey(session.user.id);
  const { key, raw } = await createApiKey(session.user.id, NAME);
  if (old) {
    await prisma.apiKey.updateMany({
      where: { id: old.id, userId: session.user.id },
      data: { revokedAt: new Date() },
    });
  }
  return NextResponse.json({ prefix: key.keyPrefix, key: raw });
}
