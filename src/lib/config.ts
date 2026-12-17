import { prisma } from "./prisma";
import { MIN_DEPOSIT_BRL } from "./wallet-limits";

export async function getAppConfig() {
  let config = await prisma.appConfig.findUnique({ where: { id: "default" } });
  if (!config) {
    config = await prisma.appConfig.create({
      data: {
        id: "default",
        markupPercent: Number(process.env.DEFAULT_MARKUP_PERCENT || 40),
        vndToBrlRate: Number(process.env.VND_BRL_RATE || 4800),
        minDepositBrl: MIN_DEPOSIT_BRL,
      },
    });
  }
  if (config.minDepositBrl < MIN_DEPOSIT_BRL) {
    config = await prisma.appConfig.update({
      where: { id: "default" },
      data: { minDepositBrl: MIN_DEPOSIT_BRL },
    });
  }
  return config;
}
