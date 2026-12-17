import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getAppConfig } from "@/lib/config";

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const summary = req.nextUrl.searchParams.get("summary") === "1";
  const config = await getAppConfig();

  if (summary) {
    const wallet = await prisma.wallet.findUnique({
      where: { userId: session.user.id },
      select: { balance: true, reserved: true },
    });
    return NextResponse.json({
      balance: wallet?.balance ?? 0,
      reserved: wallet?.reserved ?? 0,
      minDepositBrl: config.minDepositBrl,
    });
  }

  const [wallet, transactions] = await Promise.all([
    prisma.wallet.findUnique({ where: { userId: session.user.id } }),
    prisma.walletTransaction.findMany({
      where: { userId: session.user.id },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  ]);

  return NextResponse.json({
    balance: wallet?.balance ?? 0,
    reserved: wallet?.reserved ?? 0,
    minDepositBrl: config.minDepositBrl,
    transactions,
  });
}
