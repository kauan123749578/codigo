import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getTichuPix, hasTichuPay, verifyTichuSignature } from "@/lib/tichupay";
import { markDepositPaid } from "@/lib/deposits";

export async function POST(req: Request) {
  const rawBody = await req.text();

  if (!verifyTichuSignature(rawBody, req.headers.get("x-webhook-signature"))) {
    return NextResponse.json({ error: "Assinatura inválida" }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ ok: true });
  }

  const event = String(body.event || req.headers.get("x-webhook-event") || "");
  if (event !== "payment.confirmed") {
    return NextResponse.json({ ok: true });
  }

  const externalId = body.external_id ? String(body.external_id) : null;
  const transactionId = body.transaction_id ? String(body.transaction_id) : null;
  if (!externalId && !transactionId) {
    return NextResponse.json({ ok: true });
  }

  const deposit = await prisma.deposit.findFirst({
    where: externalId
      ? { id: externalId }
      : { mpPaymentId: transactionId! },
  });
  if (!deposit || deposit.status === "paid") {
    return NextResponse.json({ ok: true });
  }

  try {
    // Confirma direto na TichuPay antes de creditar, para não depender só do corpo recebido
    const pix = hasTichuPay()
      ? await getTichuPix(deposit.mpPaymentId || transactionId || deposit.id)
      : null;
    if (!pix || pix.status !== "paid") {
      return NextResponse.json({ ok: true });
    }
    if (Math.round(pix.amountReais * 100) < deposit.amount) {
      console.error("TichuPay webhook: valor pago menor que o depósito", deposit.id);
      return NextResponse.json({ ok: true });
    }

    await markDepositPaid(deposit.id, pix.status);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("TichuPay webhook error", error);
    // 5xx faz a TichuPay tentar de novo
    return NextResponse.json({ error: "Falha temporária" }, { status: 500 });
  }
}
