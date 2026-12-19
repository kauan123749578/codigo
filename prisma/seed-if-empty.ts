import { PrismaClient } from "@prisma/client";
import { spawnSync } from "node:child_process";
import { ensureStaff } from "./ensure-staff";

const prisma = new PrismaClient();

async function main() {
  const users = await prisma.user.count();
  if (users > 0) {
    console.log(`[zayonotp] seed pulado — ${users} usuário(s) já existem`);
  } else {
    const result = spawnSync("npx", ["tsx", "prisma/seed.ts"], {
      stdio: "inherit",
      shell: process.platform === "win32",
      env: process.env,
    });
    if (result.status !== 0) {
      process.exit(result.status ?? 1);
    }
  }

  await ensureStaff(prisma);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
