import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { OtpGmailError, requestProviderNextCode } from "@/lib/otpgmail";
import { acceptsMoreCodes, applyMailOrderState, publicMailOrder } from "@/lib/mail-orders";
import { hit, tooMany } from "@/lib/rate-limit";

type Params = { params: Promise<{ id: string }> };

const ERRORS: Record<string, string> = {
  NEXT_CODE_FEE_CONFIRM: "A janela grátis desta caixa acabou — alugue uma nova caixa.",
  EMAIL_BANNED: "Este e-mail foi bloqueado pelo serviço — alugue uma nova caixa.",
  ORDER_EXPIRED: "Esta caixa não aceita mais códigos (limite atingido ou período encerrado).",
  ORDER_NOT_CANCELLABLE: "Aguarde o primeiro código chegar.",
};

/** Pede para a caixa esperar um novo código (grátis — nunca confirma taxa). */
export async function POST(_req: Request, { params }: Params) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }
  const limit = hit(`nextcode:${session.user.id}`, 20, 60_000);
  if (!limit.ok) return tooMany(limit.retryAfterSec);

  const { id } = await params;
  const order = await prisma.order.findFirst({ where: { id, userId: session.user.id } });
  if (!order) {
    return NextResponse.json({ error: "Pedido não encontrado" }, { status: 404 });
  }
  if (!acceptsMoreCodes(order)) {
    return NextResponse.json(
      { error: order.status === "waiting_code" ? ERRORS.ORDER_NOT_CANCELLABLE : ERRORS.ORDER_EXPIRED },
      { status: 409 }
    );
  }
  if (!process.env.OTPGMAIL_API_KEY || order.providerOrderId.startsWith("demo_")) {
    return NextResponse.json({ order: publicMailOrder(order) });
  }

  try {
    const remote = await requestProviderNextCode(order.providerOrderId);
    const updated = await applyMailOrderState(order, remote);
    return NextResponse.json({ order: publicMailOrder(updated) });
  } catch (e) {
    if (e instanceof OtpGmailError && e.status === 409) {
      return NextResponse.json({ error: ERRORS[e.code || ""] || ERRORS.ORDER_EXPIRED }, { status: 409 });
    }
    return NextResponse.json({ error: "Fornecedor indisponível, tente de novo em instantes." }, { status: 502 });
  }
}
