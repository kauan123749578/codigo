import { NextResponse } from "next/server";
import { isStaff } from "@/lib/roles";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getAppConfig } from "@/lib/config";
import { getProviderBalance } from "@/lib/otpgmail";

export async function GET() {
  const session = await auth();
  if (!session?.user || !isStaff(session.user.role)) {
    return NextResponse.json({ error: "Acesso negado" }, { status: 403 });
  }

  const config = await getAppConfig();
  let providerBalance: number | null = null;
  try {
    if (session.user.role === "owner" && process.env.OTPGMAIL_API_KEY) {
      providerBalance = await getProviderBalance();
    }
  } catch {
    providerBalance = null;
  }

  const [users, orders, deposits] = await Promise.all([
    prisma.user.count(),
    prisma.order.count(),
    prisma.deposit.count({ where: { status: "paid" } }),
  ]);

  return NextResponse.json({
    config,
    providerBalance,
    stats: { users, orders, deposits },
  });
}

const schema = z.object({
  markupPercent: z.number().min(0).max(500),
  vndToBrlRate: z.number().positive(),
  minDepositBrl: z.number().int().min(2000),
  emailMarkupPercent: z.number().min(0).max(2000),
  emailMinBrl: z.number().int().min(1),
  smsMarkupPercent: z.number().min(0).max(2000),
  smsMinBrl: z.number().int().min(1),
});

export async function PUT(req: Request) {
  const session = await auth();
  if (!session?.user || !isStaff(session.user.role)) {
    return NextResponse.json({ error: "Acesso negado" }, { status: 403 });
  }

  const data = schema.parse(await req.json());
  const config = await prisma.appConfig.upsert({
    where: { id: "default" },
    update: data,
    create: { id: "default", ...data },
  });

  return NextResponse.json({ config });
}
