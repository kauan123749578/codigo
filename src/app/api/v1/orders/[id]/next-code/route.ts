import {
  apiErr,
  apiOk,
  isApiUser,
  requireApiUser,
  serializeOrder,
} from "@/lib/api-v1";
import { OtpGmailError, requestProviderNextCode } from "@/lib/otpgmail";
import { acceptsMoreCodes, applyMailOrderState } from "@/lib/mail-orders";
import { prisma } from "@/lib/prisma";
import { hit } from "@/lib/rate-limit";

type Params = { params: Promise<{ id: string }> };

const ERRORS: Record<string, string> = {
  NEXT_CODE_FEE_CONFIRM: "A janela grátis desta caixa acabou — alugue uma nova caixa.",
  EMAIL_BANNED: "Este e-mail foi bloqueado pelo serviço — alugue uma nova caixa.",
  ORDER_EXPIRED: "Esta caixa não aceita mais códigos (limite atingido ou período encerrado).",
};

/** Faz a caixa voltar a esperar um novo código (grátis — nunca confirma taxa). */
export async function POST(req: Request, { params }: Params) {
  const user = await requireApiUser(req);
  if (!isApiUser(user)) return user;

  const limit = hit(`v1nextcode:${user.id}`, 30, 60_000);
  if (!limit.ok) {
    return apiErr("RATE_LIMITED", 429, {
      message: "Muitas chamadas — tente de novo em instantes",
      retryable: true,
      retryAfterSec: limit.retryAfterSec,
    });
  }

  const { id } = await params;
  const order = await prisma.order.findFirst({ where: { id, userId: user.id } });
  if (!order) {
    return apiErr("NOT_FOUND", 404, { message: "Pedido não encontrado" });
  }
  if (!acceptsMoreCodes(order)) {
    return apiErr(order.status === "waiting_code" ? "ORDER_NOT_READY" : "ORDER_EXPIRED", 409, {
      message:
        order.status === "waiting_code" ? "Aguarde o primeiro código chegar." : ERRORS.ORDER_EXPIRED,
    });
  }
  if (!process.env.OTPGMAIL_API_KEY || order.providerOrderId.startsWith("demo_")) {
    return apiOk(serializeOrder(order));
  }

  try {
    const remote = await requestProviderNextCode(order.providerOrderId);
    const updated = await applyMailOrderState(order, remote);
    return apiOk(serializeOrder(updated));
  } catch (e) {
    if (e instanceof OtpGmailError && e.status === 409) {
      const code = e.code || "ORDER_EXPIRED";
      return apiErr(code, 409, { message: ERRORS[code] || ERRORS.ORDER_EXPIRED });
    }
    return apiErr("PROVIDER_ERROR", 502, {
      message: "Fornecedor indisponível, tente de novo em instantes.",
      retryable: true,
      retryAfterSec: 5,
    });
  }
}
