import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import QRCode from "qrcode";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getAppConfig } from "@/lib/config";
import {
  createMockPix,
  createTichuPix,
  hasTichuPay,
  publicWebhookUrl,
} from "@/lib/tichupay";
import { serializeDeposit } from "@/lib/deposits";
import { fromCentavos, toCentavos } from "@/lib/format";
import { hit, tooMany } from "@/lib/rate-limit";
import { isProduction } from "@/lib/env";
import { MAX_DEPOSIT_BRL } from "@/lib/wallet-limits";
import { isMaintenance, MAINTENANCE_MESSAGE } from "@/lib/maintenance";

const schema = z.object({
  amount: z.number().positive().max(100000), // reais
});

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  if (isMaintenance()) {
    return NextResponse.json({ error: MAINTENANCE_MESSAGE }, { status: 503 });
  }

  const limit = hit(`deposit:${session.user.id}`, 10, 10 * 60_000);
  if (!limit.ok) return tooMany(limit.retryAfterSec, "Muitos PIX gerados. Aguarde alguns minutos.");
  if (!hasTichuPay() && isProduction()) {
    return NextResponse.json({ error: "Pagamentos indisponíveis no momento." }, { status: 503 });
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
    if (centavos > MAX_DEPOSIT_BRL) {
      return NextResponse.json(
        { error: `Valor máximo é R$ ${(MAX_DEPOSIT_BRL / 100).toFixed(2).replace(".", ",")}` },
        { status: 400 }
      );
    }

    const deposit = await prisma.deposit.create({
      data: {
        userId: session.user.id,
        amount: centavos,
        status: "pending",
        idempotencyKey: randomUUID(),
      },
    });

    const reais = fromCentavos(centavos);
    let pix: {
      id: string;
      status: string;
      pixCopyPaste: string | null;
      qrCodeBase64: string | null;
    };

    if (hasTichuPay()) {
      try {
        pix = await createTichuPix({
          amountReais: reais,
          description: `ZayonOTP - saldo R$ ${reais.toFixed(2).replace(".", ",")}`,
          externalId: deposit.id,
          webhookUrl: publicWebhookUrl(),
          customer: { id: session.user.id, name: session.user.name || undefined },
        });
      } catch (error) {
        await prisma.deposit.update({
          where: { id: deposit.id },
          data: { status: "cancelled", mpStatus: "gateway_error" },
        });
        console.error("TichuPay create error", error);
        return NextResponse.json(
          { error: "Não foi possível gerar o PIX agora. Tente de novo em instantes." },
          { status: 502 }
        );
      }
    } else {
      pix = createMockPix({ amountReais: reais, externalId: deposit.id });
    }

    let qrBase64 = pix.qrCodeBase64;
    if (!qrBase64 && pix.pixCopyPaste) {
      const dataUrl = await QRCode.toDataURL(pix.pixCopyPaste, { margin: 1, width: 280 });
      qrBase64 = dataUrl.split(",")[1] || dataUrl;
    }

    const updated = await prisma.deposit.update({
      where: { id: deposit.id },
      data: {
        mpPaymentId: pix.id,
        mpStatus: pix.status,
        pixQrCode: pix.pixCopyPaste,
        pixQrCodeBase64: qrBase64,
        pixCopyPaste: pix.pixCopyPaste,
      },
    });

    return NextResponse.json({ deposit: serializeDeposit(updated) });
  } catch (e) {
    if (e instanceof z.ZodError) {
      return NextResponse.json({ error: "Valor inválido" }, { status: 400 });
    }
    console.error(e);
    return NextResponse.json({ error: "Erro ao gerar PIX" }, { status: 500 });
  }
}
