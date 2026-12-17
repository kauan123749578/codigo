import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const email = (process.env.ADMIN_EMAIL || "admin@mailflow.app").toLowerCase();
  const password = process.env.ADMIN_PASSWORD || "admin123";
  const passwordHash = await bcrypt.hash(password, 10);

  const admin = await prisma.user.upsert({
    where: { email },
    update: {
      passwordHash,
      role: "admin",
      name: "Admin MailFlow",
    },
    create: {
      email,
      name: "Admin MailFlow",
      passwordHash,
      role: "admin",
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

  // Demo user com saldo para testar UI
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

  console.log("Seed OK");
  console.log(`Admin: ${admin.email} / ${password}`);
  console.log("Demo: demo@mailflow.app / demo123 (R$ 50,00)");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
