import { z } from "zod";
import {
  apiErr,
  apiOk,
  isApiUser,
  refreshOrders,
  requireApiUser,
  serializeOrder,
} from "@/lib/api-v1";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  orderIds: z.array(z.string().min(1)).min(1).max(100),
});

/**
 * Status em lote — sincroniza até 100 pedidos numa chamada.
 * Preferível a N× GET /orders/{id} em automações.
 */
export async function POST(req: Request) {
  const user = await requireApiUser(req);
  if (!isApiUser(user)) return user;

  try {
    const body = schema.parse(await req.json());
    const orders = await prisma.order.findMany({
      where: { userId: user.id, id: { in: body.orderIds } },
    });

    const refreshed = await refreshOrders(orders);
    const byId = new Map(refreshed.map((o) => [o.id, o]));

    // Mantém a ordem pedida; IDs desconhecidos são omitidos
    const data = body.orderIds
      .map((id) => byId.get(id))
      .filter(Boolean)
      .map((o) => serializeOrder(o!));

    return apiOk(data);
  } catch (e) {
    if (e instanceof z.ZodError) {
      return apiErr("VALIDATION_ERROR", 400, {
        message: "Body inválido — envie { orderIds: string[] } (1–100)",
        details: e.flatten(),
      });
    }
    return apiErr("PROVIDER_ERROR", 500, {
      message: "Erro ao consultar status",
      retryable: true,
      retryAfterSec: 3,
    });
  }
}
