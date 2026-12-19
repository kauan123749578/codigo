import { NextResponse } from "next/server";
import { isStaff } from "@/lib/roles";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { creditWallet, debitWallet } from "@/lib/wallet";
import { toCentavos } from "@/lib/format";

const schema = z.object({
  email: z.string().email(),
  amount: z.number().positive(), // reais
  reason: z.string().min(2).max(200).default("Crédito manual admin"),
  mode: z.enum(["credit", "debit"]).default("credit"),
});

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user || !isStaff(session.user.role)) {
    return NextResponse.json({ error: "Acesso negado" }, { status: 403 });
  }

  try {
    const data = schema.parse(await req.json());
    const user = await prisma.user.findUnique({
      where: { email: data.email.toLowerCase() },
      include: { wallet: true },
    });
    if (!user || !user.wallet) {
      return NextResponse.json({ error: "Usuário não encontrado" }, { status: 404 });
    }

    const centavos = toCentavos(data.amount);
    if (data.mode === "credit") {
      await creditWallet({
        userId: user.id,
        amount: centavos,
        type: "admin_credit",
        description: data.reason,
      });
    } else {
      await debitWallet({
        userId: user.id,
        amount: centavos,
        type: "admin_debit",
        description: data.reason,
      });
    }

    const wallet = await prisma.wallet.findUnique({ where: { userId: user.id } });
    return NextResponse.json({ balance: wallet?.balance ?? 0 });
  } catch (e) {
    if (e instanceof z.ZodError) {
      return NextResponse.json({ error: "Dados inválidos" }, { status: 400 });
    }
    const msg = e instanceof Error ? e.message : "Erro";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
