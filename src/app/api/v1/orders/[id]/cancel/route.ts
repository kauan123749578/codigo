import {
  apiErr,
  apiOk,
  isApiUser,
  requireApiUser,
  serializeOrder,
} from "@/lib/api-v1";
import { cancelProviderOrder, OtpGmailError } from "@/lib/otpgmail";
import { cancelAndRefundMailOrder } from "@/lib/mail-orders";
import { prisma } from "@/lib/prisma";

type Params = { params: Promise<{ id: string }> };

/** Cancela pedido aguardando código e reembolsa 100%. */
export async function POST(req: Request, { params }: Params) {
  const user = await requireApiUser(req);
  if (!isApiUser(user)) return user;

  const { id } = await params;
  const order = await prisma.order.findFirst({
    where: { id, userId: user.id },
  });
  if (!order) {
    return apiErr("NOT_FOUND", 404, { message: "Pedido não encontrado" });
  }

  const otp = JSON.parse(order.otpJson || "[]") as unknown[];
  if (order.status !== "waiting_code" || otp.length > 0) {
    return apiErr("ORDER_NOT_CANCELLABLE", 400, {
      message: "Só é possível cancelar pedidos aguardando o primeiro código",
    });
  }

  try {
    if (
      process.env.OTPGMAIL_API_KEY &&
      !order.providerOrderId.startsWith("demo_")
    ) {
      await cancelProviderOrder(order.providerOrderId);
    }

    const refunded = await cancelAndRefundMailOrder(order);
    const updated = (await prisma.order.findUnique({ where: { id: order.id } })) ?? order;
    if (!refunded && updated.status !== "cancelled") {
      return apiErr("ORDER_NOT_CANCELLABLE", 400, {
        message: "Só é possível cancelar pedidos aguardando o primeiro código",
      });
    }

    return apiOk({
      ...serializeOrder(updated),
      refunded: order.priceBrl / 100,
    });
  } catch (e) {
    const code = e instanceof OtpGmailError ? e.code : "PROVIDER_ERROR";
    return apiErr(code, 502, {
      message: e instanceof Error ? e.message : "Falha ao cancelar",
      retryable: true,
      retryAfterSec: 5,
    });
  }
}
