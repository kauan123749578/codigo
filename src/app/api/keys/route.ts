import { NextResponse } from "next/server";
import { createHash, randomBytes } from "crypto";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

function hashKey(key: string) {
  return createHash("sha256").update(key).digest("hex");
}

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const keys = await prisma.apiKey.findMany({
    where: { userId: session.user.id, revokedAt: null },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      keyPrefix: true,
      lastUsedAt: true,
      createdAt: true,
    },
  });

  return NextResponse.json({ keys });
}

const createSchema = z.object({
  name: z.string().min(1).max(60).default("Default"),
});

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const body = createSchema.parse(await req.json().catch(() => ({})));
  const raw = `mf_${randomBytes(24).toString("hex")}`;
  const key = await prisma.apiKey.create({
    data: {
      userId: session.user.id,
      name: body.name,
      keyHash: hashKey(raw),
      keyPrefix: raw.slice(0, 10),
    },
  });

  return NextResponse.json({
    key: {
      id: key.id,
      name: key.name,
      keyPrefix: key.keyPrefix,
      createdAt: key.createdAt,
      secret: raw, // só nesta resposta
    },
  });
}

export async function DELETE(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const { id } = z.object({ id: z.string() }).parse(await req.json());
  await prisma.apiKey.updateMany({
    where: { id, userId: session.user.id },
    data: { revokedAt: new Date() },
  });

  return NextResponse.json({ ok: true });
}
