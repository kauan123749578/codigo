import { NextResponse } from "next/server";
import { isStaff } from "@/lib/roles";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

async function requireAdmin() {
  const session = await auth();
  return isStaff(session?.user?.role) ? session : null;
}

export async function GET() {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: "Acesso negado" }, { status: 403 });
  }
  const items = await prisma.notification.findMany({
    where: { kind: "admin" },
    orderBy: { createdAt: "desc" },
    take: 50,
    include: { user: { select: { email: true } } },
  });
  return NextResponse.json({
    items: items.map((n) => ({
      id: n.id,
      title: n.title,
      body: n.body,
      target: n.user?.email ?? "Todos",
      createdAt: n.createdAt.toISOString(),
    })),
  });
}

const schema = z.object({
  title: z.string().trim().min(2).max(120),
  body: z.string().trim().min(2).max(1000),
  email: z.string().trim().email().optional().or(z.literal("")),
});

export async function POST(req: Request) {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: "Acesso negado" }, { status: 403 });
  }
  try {
    const data = schema.parse(await req.json());
    let userId: string | null = null;
    if (data.email) {
      const user = await prisma.user.findUnique({
        where: { email: data.email.toLowerCase() },
        select: { id: true },
      });
      if (!user) {
        return NextResponse.json({ error: "Usuário não encontrado" }, { status: 404 });
      }
      userId = user.id;
    }
    await prisma.notification.create({
      data: { kind: "admin", title: data.title, body: data.body, userId },
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof z.ZodError) {
      return NextResponse.json({ error: "Preencha título e mensagem" }, { status: 400 });
    }
    throw e;
  }
}

export async function DELETE(req: Request) {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: "Acesso negado" }, { status: 403 });
  }
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id obrigatório" }, { status: 400 });
  await prisma.notification.deleteMany({ where: { id, kind: "admin" } });
  return NextResponse.json({ ok: true });
}
