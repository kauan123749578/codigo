import { prisma } from "./prisma";

export async function getAppConfig() {
  let config = await prisma.appConfig.findUnique({ where: { id: "default" } });
  if (!config) {
    config = await prisma.appConfig.create({
      data: {
        id: "default",
        markupPercent: Number(process.env.DEFAULT_MARKUP_PERCENT || 40),
        vndToBrlRate: Number(process.env.VND_BRL_RATE || 4800),
        minDepositBrl: 500,
      },
    });
  }
  return config;
}
