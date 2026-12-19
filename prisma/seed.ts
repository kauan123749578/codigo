import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const production = process.env.NODE_ENV === "production" || Boolean(process.env.RAILWAY_ENVIRONMENT);
  // Em produção as contas de dono/admin vêm de OWNER_* e ADMIN_* (prisma/ensure-staff.ts)
  const admin = production ? null : await prisma.user.upsert({
    where: { email: "admin@zayonotp.com" },
    update: {},
    create: {
      email: "admin@zayonotp.com",
      name: "Dono ZayonOTP",
      passwordHash: await bcrypt.hash("admin123", 10),
      role: "owner",
      level: 10,
      wallet: { create: { balance: 0 } },
    },
  });

  await prisma.appConfig.upsert({
    where: { id: "default" },
    update: {
      minDepositBrl: 2000,
    },
    create: {
      id: "default",
      markupPercent: Number(process.env.DEFAULT_MARKUP_PERCENT || 40),
      vndToBrlRate: Number(process.env.VND_BRL_RATE || 4800),
      minDepositBrl: 2000,
    },
  });

  // Demo user com saldo para testar UI — nunca em produção (saldo gastaria no fornecedor real)
  if (!production) {
  const demoHash = await bcrypt.hash("demo123", 10);
  await prisma.user.upsert({
    where: { email: "demo@mailflow.app" },
    update: {},
    create: {
      email: "demo@mailflow.app",
      name: "Demo User",
      passwordHash: demoHash,
      role: "user",
      level: 0,
      wallet: { create: { balance: 5000 } }, // R$ 50
    },
  });

  }

  console.log("Seed OK");
  if (admin) console.log(`Admin: ${admin.email}`);
  if (!production) console.log("Demo: demo@mailflow.app / demo123 (R$ 50,00)");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
