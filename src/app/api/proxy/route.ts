import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { getAppConfig } from "@/lib/config";
import { vndToBrlCentavos } from "@/lib/pricing";
import {
  createProxyOrder,
  getProxyCatalog,
  OtpGmailError,
} from "@/lib/otpgmail-shop";
import { chargeAndRecordShopOrder } from "@/lib/shop-purchase";
import { prisma } from "@/lib/prisma";

function unitPriceVnd(p: Awaited<ReturnType<typeof getProxyCatalog>>["products"][0], days: number) {
  if (p.warranty?.available) {
    const extra = Math.max(0, days - 1) * p.warranty.perDayVnd;
    return p.warranty.basePriceVnd + extra;
  }
  return p.plans[0]?.priceVnd ?? 1400;
}

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const config = await getAppConfig();
  const catalog = await getProxyCatalog();
  const products = catalog.products.map((p) => {
    const days = p.warranty?.defaultDays ?? 30;
    const vnd = unitPriceVnd(p, days);
    return {
      ...p,
      displayName: p.name || p.type.replace(/_/g, " "),
      defaultDays: days,
      unitPriceVnd: vnd,
      priceBrlCentavos: vndToBrlCentavos(vnd, config),
    };
  });

  const orders = await prisma.shopOrder.findMany({
    where: { userId: session.user.id, kind: "proxy" },
    orderBy: { createdAt: "desc" },
    take: 30,
  });

  return NextResponse.json({
    enabled: catalog.enabled,
    maxQuantity: catalog.maxQuantity,
    products,
    orders: orders.map((o) => ({
      ...o,
      payload: JSON.parse(o.payloadJson || "{}"),
    })),
  });
}

const buySchema = z.object({
  productId: z.number().int(),
  days: z.number().int().min(1).max(90).default(30),
  quantity: z.number().int().min(1).max(100).default(1),
  autoReplace: z.boolean().optional(),
});

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  try {
    const body = buySchema.parse(await req.json());
    const config = await getAppConfig();
    const catalog = await getProxyCatalog();
    const product = catalog.products.find((p) => p.productId === body.productId);
    if (!product || product.stock <= 0) {
      return NextResponse.json({ error: "Proxy indisponível" }, { status: 409 });
    }

    const qty = Math.min(body.quantity, catalog.maxQuantity || 100);
    const vnd = unitPriceVnd(product, body.days);
    const autoExtra =
      body.autoReplace && product.autoReplace?.available
        ? product.autoReplace.priceVnd
        : 0;
    const unitVnd = vnd + autoExtra;
    const total = vndToBrlCentavos(unitVnd, config) * qty;
    const idempotencyKey = randomUUID();

    let providerData: Record<string, unknown>;
    try {
      providerData = (await createProxyOrder({
        productId: body.productId,
        days: body.days,
        quantity: qty,
        autoReplace: body.autoReplace,
        idempotencyKey,
      })) as Record<string, unknown>;
    } catch (e) {
      if (e instanceof OtpGmailError) {
        return NextResponse.json({ error: e.message }, { status: e.status || 502 });
      }
      throw e;
    }

    try {
      const order = await chargeAndRecordShopOrder({
        userId: session.user.id,
        kind: "proxy",
        title: `Proxy · ${product.name || product.type} ×${qty}`,
        quantity: qty,
        priceBrl: total,
        costVnd: unitVnd * qty,
        idempotencyKey,
        providerOrderId: String(providerData.id || ""),
        status: String(providerData.status || "completed"),
        payload: providerData,
      });
      return NextResponse.json({ order: { ...order, payload: providerData } });
    } catch {
      return NextResponse.json({ error: "Saldo insuficiente" }, { status: 402 });
    }
  } catch (e) {
    if (e instanceof z.ZodError) {
      return NextResponse.json({ error: "Dados inválidos" }, { status: 400 });
    }
    console.error(e);
    return NextResponse.json({ error: "Falha na compra" }, { status: 500 });
  }
}
