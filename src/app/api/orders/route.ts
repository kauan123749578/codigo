import { NextResponse } from "next/server";
import { isProduction } from "@/lib/env";
import { randomUUID } from "crypto";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getAppConfig } from "@/lib/config";
import { getCatalogServices } from "@/lib/services-catalog";
import { createProviderOrders, OtpGmailError } from "@/lib/otpgmail";
import { creditWallet, debitWallet } from "@/lib/wallet";
import { publicMailOrder } from "@/lib/mail-orders";
import { isMaintenance, MAINTENANCE_ERROR } from "@/lib/maintenance";
import { canBuyIcloud } from "@/lib/roles";
import {
  isSelectableWarehouse,
  warehouseLabel,
  warehousePrice,
  warehouseStock,
} from "@/lib/warehouses";

const schema = z.object({
  service: z.string().min(1),
  domain: z.enum(["gmail.com", "icloud.com"]).default("gmail.com"),
  quantity: z.number().int().min(1).max(20).default(1),
  warehouse: z.number().int().refine(isSelectableWarehouse).default(99),
});

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const orders = await prisma.order.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return NextResponse.json({ orders: orders.map(publicMailOrder) });
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  if (isMaintenance()) {
    return NextResponse.json({ error: MAINTENANCE_ERROR }, { status: 503 });
  }
  if (!process.env.OTPGMAIL_API_KEY && isProduction()) {
    return NextResponse.json({ error: "Serviço temporariamente indisponível." }, { status: 503 });
  }

  try {
    const body = schema.parse(await req.json());
    if (body.domain === "icloud.com" && !canBuyIcloud(session.user.role)) {
      return NextResponse.json({ error: "iCloud não está disponível para a sua conta" }, { status: 403 });
    }
    const catalog = await getCatalogServices();
    const service = catalog.find((s) => s.code === body.service);
    if (!service) {
      return NextResponse.json({ error: "Serviço não encontrado" }, { status: 404 });
    }

    const offer =
      body.domain === "icloud.com" ? service.icloud : service.gmail;
    if (!offer) {
      return NextResponse.json(
        { error: "Este serviço não oferece iCloud" },
        { status: 400 }
      );
    }
    const whStock = warehouseStock(service.warehouses, body.domain, body.warehouse);
    if (whStock === null) {
      return NextResponse.json(
        { error: `${warehouseLabel(body.warehouse)} não vende este serviço` },
        { status: 400 }
      );
    }
    if (!offer.available || whStock <= 0) {
      return NextResponse.json({ error: "Sem estoque no momento" }, { status: 409 });
    }

    const unitPrice = warehousePrice(service.warehouses, body.domain, body.warehouse);
    if (unitPrice === null) {
      return NextResponse.json({ error: "Preço indisponível, tente outro armazém" }, { status: 409 });
    }
    const totalPrice = unitPrice * body.quantity;
    const idempotencyKey = randomUUID();

    // Debita antes de chamar o fornecedor
    try {
      await debitWallet({
        userId: session.user.id,
        amount: totalPrice,
        type: "purchase",
        description: `Compra ${body.quantity}x ${service.name} (${body.domain})`,
        referenceId: idempotencyKey,
      });
    } catch {
      return NextResponse.json({ error: "Saldo insuficiente" }, { status: 402 });
    }

    let providerResult;
    try {
      if (!process.env.OTPGMAIL_API_KEY) {
        // Modo demo sem chave do fornecedor
        const demoOrders = Array.from({ length: body.quantity }).map((_, i) => ({
          orderId: `demo_${idempotencyKey}_${i}`,
          service: body.service,
          domain: body.domain,
          email: `temp${Date.now()}${i}@${body.domain === "icloud.com" ? "icloud.com" : "gmail.com"}`,
          status: "waiting_code",
          price: offer.priceVnd,
          otp: [] as { code: string; receivedAt: number }[],
          codeDeadlineAt: Math.floor(Date.now() / 1000) + 25 * 60,
          rentExpiresAt: Math.floor(Date.now() / 1000) + 24 * 3600,
          createdAt: Math.floor(Date.now() / 1000),
          warehouse: 99,
          nextCodeFee: null,
          listening: false,
          listenUntil: null,
          nextCodeBlocked: false,
          nextCodeBlockReason: null,
        }));
        providerResult = { orders: demoOrders };
      } else {
        providerResult = await createProviderOrders({
          service: body.service,
          quantity: body.quantity,
          domain: body.domain,
          warehouse: body.warehouse,
          idempotencyKey,
        });
      }
    } catch (e) {
      await creditWallet({
        userId: session.user.id,
        amount: totalPrice,
        type: "refund",
        description: `Reembolso — falha ao alugar ${service.name}`,
        referenceId: idempotencyKey,
      });
      const msg =
        e instanceof OtpGmailError ? e.message : "Falha no fornecedor";
      return NextResponse.json({ error: msg }, { status: 502 });
    }

    const created = [];
    for (const po of providerResult.orders) {
      const order = await prisma.order.create({
        data: {
          userId: session.user.id,
          providerOrderId: po.orderId,
          serviceCode: body.service,
          serviceName: service.name,
          domain: po.domain || body.domain,
          email: po.email,
          status: po.status || "waiting_code",
          otpJson: JSON.stringify(po.otp || []),
          costVnd: po.price,
          priceBrl: unitPrice,
          warehouse: po.warehouse,
          codeDeadlineAt: po.codeDeadlineAt
            ? new Date(po.codeDeadlineAt * 1000)
            : null,
          rentExpiresAt: po.rentExpiresAt
            ? new Date(po.rentExpiresAt * 1000)
            : null,
          idempotencyKey: `${idempotencyKey}:${po.orderId}`,
        },
      });
      created.push(publicMailOrder(order));
    }

    // Reembolsa o que não foi entregue (entrega parcial)
    const missing = body.quantity - created.length;
    if (missing > 0) {
      await creditWallet({
        userId: session.user.id,
        amount: missing * unitPrice,
        type: "refund",
        description: `Reembolso parcial — ${missing} caixa(s) não entregues`,
        referenceId: idempotencyKey,
      });
    }

    await getAppConfig(); // ensure config exists

    return NextResponse.json({ orders: created }, { status: 201 });
  } catch (e) {
    if (e instanceof z.ZodError) {
      return NextResponse.json({ error: "Dados inválidos" }, { status: 400 });
    }
    console.error(e);
    return NextResponse.json({ error: "Erro ao criar pedido" }, { status: 500 });
  }
}
