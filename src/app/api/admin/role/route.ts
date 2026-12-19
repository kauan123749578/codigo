import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  email: z.string().email(),
  role: z.enum(["admin", "user"]),
});

export async function POST(req: Request) {
  const session = await auth();
  if (session?.user?.role !== "owner") {
    return NextResponse.json({ error: "Só o dono pode mudar cargos" }, { status: 403 });
  }

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Dados inválidos" }, { status: 400 });
  }

  const user = await prisma.user.findUnique({ where: { email: parsed.data.email.toLowerCase() } });
  if (!user) {
    return NextResponse.json({ error: "Usuário não encontrado — ele precisa criar a conta primeiro" }, { status: 404 });
  }
  if (user.role === "owner") {
    return NextResponse.json({ error: "Não dá para mudar o cargo do dono" }, { status: 400 });
  }

  await prisma.user.update({ where: { id: user.id }, data: { role: parsed.data.role } });
  return NextResponse.json({ ok: true, email: user.email, role: parsed.data.role });
}
