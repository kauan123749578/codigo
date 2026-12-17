import {
  apiErr,
  apiOk,
  isApiUser,
  refreshOrder,
  requireApiUser,
  serializeOrder,
} from "@/lib/api-v1";
import { prisma } from "@/lib/prisma";

type Params = { params: Promise<{ id: string }> };

/** Consulta um pedido e sincroniza OTP com o fornecedor. */
export async function GET(req: Request, { params }: Params) {
  const user = await requireApiUser(req);
  if (!isApiUser(user)) return user;

  const { id } = await params;
  const order = await prisma.order.findFirst({
    where: { id, userId: user.id },
  });
  if (!order) {
    return apiErr("NOT_FOUND", 404, { message: "Pedido não encontrado" });
  }

  const refreshed = await refreshOrder(order);
  return apiOk(serializeOrder(refreshed));
}
