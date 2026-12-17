import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import QRCode from "qrcode";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getAppConfig } from "@/lib/config";
import { createMockPixPayment, createPixPayment } from "@/lib/mercadopago";
import { fromCentavos, toCentavos } from "@/lib/format";

const schema = z.object({
  amount: z.number().positive(), // reais
});

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id || !session.user.email) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  try {
    const { amount } = schema.parse(await req.json());
    const config = await getAppConfig();
    const centavos = toCentavos(amount);

    if (centavos < config.minDepositBrl) {
      return NextResponse.json(
        {
          error: `Valor mínimo é R$ ${(config.minDepositBrl / 100).toFixed(2).replace(".", ",")}`,
        },
        { status: 400 }
      );
    }

    const idempotencyKey = randomUUID();
    const deposit = await prisma.deposit.create({
      data: {
        userId: session.user.id,
        amount: centavos,
        status: "pending",
        idempotencyKey,
      },
    });

    let pix;
    if (process.env.MERCADOPAGO_ACCESS_TOKEN) {
      pix = await createPixPayment({
        amountReais: fromCentavos(centavos),
        description: `MailFlow — crédito R$ ${fromCentavos(centavos).toFixed(2)}`,
        email: session.user.email,
        externalReference: deposit.id,
      });
    } else {
      pix = createMockPixPayment({
        amountReais: fromCentavos(centavos),
        externalReference: deposit.id,
      });
    }

    let qrBase64 = pix.qrCodeBase64;
    if (!qrBase64 && pix.qrCode) {
      qrBase64 = await QRCode.toDataURL(pix.qrCode, { margin: 1, width: 280 });
      // strip data URL prefix for consistency with MP
      if (qrBase64.startsWith("data:")) {
        qrBase64 = qrBase64.split(",")[1] || qrBase64;
      }
    }

    const updated = await prisma.deposit.update({
      where: { id: deposit.id },
      data: {
        mpPaymentId: pix.paymentId,
        mpStatus: pix.status,
        pixQrCode: pix.qrCode,
        pixQrCodeBase64: qrBase64,
        pixCopyPaste: pix.qrCode,
      },
    });

    return NextResponse.json({
      deposit: {
        id: updated.id,
        amount: updated.amount,
        status: updated.status,
        pixQrCode: updated.pixQrCode,
        pixQrCodeBase64: updated.pixQrCodeBase64,
        pixCopyPaste: updated.pixCopyPaste,
        mock: !process.env.MERCADOPAGO_ACCESS_TOKEN,
      },
    });
  } catch (e) {
    if (e instanceof z.ZodError) {
      return NextResponse.json({ error: "Valor inválido" }, { status: 400 });
    }
    console.error(e);
    return NextResponse.json({ error: "Erro ao gerar PIX" }, { status: 500 });
  }
}
