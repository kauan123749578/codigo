import { PrismaClient } from "@prisma/client";
import { spawnSync } from "node:child_process";

const prisma = new PrismaClient();

async function main() {
  const users = await prisma.user.count();
  if (users > 0) {
    console.log(`[zayonotp] seed pulado — ${users} usuário(s) já existem`);
    const ownerEmail = process.env.ADMIN_EMAIL?.toLowerCase();
    if (ownerEmail) {
      const { count } = await prisma.user.updateMany({ where: { email: ownerEmail }, data: { role: "owner" } });
      if (count) console.log("[zayonotp] conta do ADMIN_EMAIL marcada como dono (owner)");
    }
    return;
  }

  const result = spawnSync("npx", ["tsx", "prisma/seed.ts"], {
    stdio: "inherit",
    shell: process.platform === "win32",
    env: process.env,
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
