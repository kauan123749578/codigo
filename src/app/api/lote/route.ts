import { NextResponse } from "next/server";
import { isProduction } from "@/lib/env";
import { randomUUID } from "crypto";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getCatalogServices } from "@/lib/services-catalog";
import { createProviderOrders, OtpGmailError } from "@/lib/otpgmail";
import { debitWallet, creditWallet } from "@/lib/wallet";
import { refreshOrders } from "@/lib/api-v1";
import { publicMailOrder } from "@/lib/mail-orders";
import { stripCost } from "@/lib/strip-cost";
import type { ShopOrder } from "@prisma/client";
import { isMaintenance, MAINTENANCE_MESSAGE } from "@/lib/maintenance";
import {
  isSelectableWarehouse,
  warehouseLabel,
  warehousePrice,
  warehouseStock,
} from "@/lib/warehouses";

/**
 * Aluguel em volume via POST /v1/orders com quantity alta.
 * (Lotes nativos do OTPGmail só são comprados na web deles; a API só lista.)
 */
const schema = z.object({
  service: z.string().min(1),
  domain: z.enum(["gmail.com", "icloud.com"]).default("gmail.com"),
  quantity: z.number().int().min(2).max(200),
  warehouse: z.number().int().refine(isSelectableWarehouse).default(99),
});

export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const loteId = new URL(req.url).searchParams.get("id");
  if (loteId) {
    const lote = await prisma.shopOrder.findFirst({
      where: { id: loteId, userId: session.user.id, kind: "lote" },
    });
    if (!lote) {
      return NextResponse.json({ error: "Lote não encontrado" }, { status: 404 });
    }
    const payload = JSON.parse(lote.payloadJson || "{}") as { orderIds?: string[] };
    const boxes = await prisma.order.findMany({
      where: { id: { in: payload.orderIds || [] }, userId: session.user.id },
      orderBy: { createdAt: "asc" },
    });
    const fresh = await refreshOrders(boxes);
    return NextResponse.json({
      boxes: fresh.map((o) => ({
        id: o.id,
        email: o.email,
        status: o.status,
        otp: JSON.parse(o.otpJson || "[]"),
      })),
    });
  }

  const [services, orders] = await Promise.all([
    getCatalogServices(),
    prisma.shopOrder.findMany({
      where: { userId: session.user.id, kind: "lote" },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
  ]);

  return NextResponse.json({
    services: stripCost(
      services.map((s) => ({
        code: s.code,
        name: s.name,
        gmail: s.gmail,
        icloud: s.icloud,
        warehouses: s.warehouses,
      }))
    ),
    orders: orders.map(publicLote),
  });
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  if (isMaintenance()) {
    return NextResponse.json({ error: MAINTENANCE_MESSAGE }, { status: 503 });
  }
  if (!process.env.OTPGMAIL_API_KEY && isProduction()) {
    return NextResponse.json({ error: "Serviço temporariamente indisponível." }, { status: 503 });
  }

  try {
    const body = schema.parse(await req.json());
    const catalog = await getCatalogServices();
    const service = catalog.find((s) => s.code === body.service);
    if (!service) {
      return NextResponse.json({ error: "Serviço não encontrado" }, { status: 404 });
    }

    const offer = body.domain === "icloud.com" ? service.icloud : service.gmail;
    const whStock = warehouseStock(service.warehouses, body.domain, body.warehouse);
    if (whStock === null) {
      return NextResponse.json(
        { error: `${warehouseLabel(body.warehouse)} não vende este serviço` },
        { status: 400 }
      );
    }
    if (!offer?.available || whStock <= 0) {
      return NextResponse.json({ error: "Sem estoque" }, { status: 409 });
    }

    const unitPrice = warehousePrice(service.warehouses, body.domain, body.warehouse);
    if (unitPrice === null) {
      return NextResponse.json({ error: "Preço indisponível, tente outro armazém" }, { status: 409 });
    }
    const totalPrice = unitPrice * body.quantity;
    const idempotencyKey = randomUUID();

    try {
      await debitWallet({
        userId: session.user.id,
        amount: totalPrice,
        type: "purchase",
        description: `Lote ${body.quantity}x ${service.name} (${body.domain})`,
        referenceId: idempotencyKey,
      });
    } catch {
      return NextResponse.json({ error: "Saldo insuficiente" }, { status: 402 });
    }

    let providerResult: {
      orders: Array<{
        orderId: string;
        email?: string;
        status: string;
        price: number;
        warehouse?: number;
        domain?: string;
      }>;
    };
    try {
      if (!process.env.OTPGMAIL_API_KEY) {
        providerResult = {
          orders: Array.from({ length: body.quantity }, (_, i) => ({
            orderId: `demo_lote_${idempotencyKey}_${i}`,
            email: `lote${Date.now()}${i}@${body.domain}`,
            status: "waiting_code",
            price: offer.priceVnd,
            warehouse: 99,
            domain: body.domain,
          })),
        };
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
        description: `Estorno lote ${service.name}`,
        referenceId: `${idempotencyKey}-refund`,
      });
      if (e instanceof OtpGmailError) {
        return NextResponse.json({ error: e.message }, { status: e.status || 502 });
      }
      throw e;
    }

    const got = providerResult.orders.length;
    if (got < body.quantity) {
      const refund = unitPrice * (body.quantity - got);
      if (refund > 0) {
        await creditWallet({
          userId: session.user.id,
          amount: refund,
          type: "refund",
          description: `Estorno parcial lote (${body.quantity - got} não entregues)`,
          referenceId: `${idempotencyKey}-partial`,
        });
      }
    }

    const createdOrders = [];
    for (const po of providerResult.orders) {
      const order = await prisma.order.create({
        data: {
          userId: session.user.id,
          providerOrderId: po.orderId,
          serviceCode: body.service,
          serviceName: service.name,
          domain: body.domain,
          email: po.email ?? null,
          status: po.status || "waiting_code",
          costVnd: po.price || 0,
          priceBrl: unitPrice,
          warehouse: po.warehouse ?? 99,
          idempotencyKey: `${idempotencyKey}-${po.orderId}`,
        },
      });
      createdOrders.push(order);
    }

    const charged = unitPrice * got;
    const shop = await prisma.shopOrder.create({
      data: {
        userId: session.user.id,
        kind: "lote",
        title: `Lote ${got}x ${service.name} (${body.domain})`,
        quantity: got,
        priceBrl: charged,
        costVnd: providerResult.orders.reduce((a, o) => a + (o.price || 0), 0),
        idempotencyKey,
        providerOrderId: createdOrders[0]?.id ?? null,
        status: got > 0 ? "completed" : "failed",
        payloadJson: JSON.stringify({
          requested: body.quantity,
          received: got,
          orderIds: createdOrders.map((o) => o.id),
          emails: createdOrders.map((o) => o.email).filter(Boolean),
        }),
      },
    });

    return NextResponse.json({
      order: publicLote(shop),
      boxes: createdOrders.map(publicMailOrder),
    });
  } catch (e) {
    if (e instanceof z.ZodError) {
      return NextResponse.json({ error: "Dados inválidos (de 2 a 200 caixas)" }, { status: 400 });
    }
    console.error(e);
    return NextResponse.json({ error: "Falha no lote" }, { status: 500 });
  }
}

function publicLote(o: ShopOrder) {
  return {
    id: o.id,
    title: o.title,
    status: o.status,
    quantity: o.quantity,
    priceBrl: o.priceBrl,
    createdAt: o.createdAt,
    payload: JSON.parse(o.payloadJson || "{}"),
  };
}