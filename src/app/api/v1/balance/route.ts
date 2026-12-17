import { prisma } from "@/lib/prisma";
import { apiOk, isApiUser, requireApiUser } from "@/lib/api-v1";

export async function GET(req: Request) {
  const user = await requireApiUser(req);
  if (!isApiUser(user)) return user;

  const wallet = await prisma.wallet.findUnique({ where: { userId: user.id } });
  return apiOk({
    balance: (wallet?.balance ?? 0) / 100,
    currency: "BRL",
    reserved: (wallet?.reserved ?? 0) / 100,
  });
}
