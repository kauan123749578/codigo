import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { getAppConfig } from "@/lib/config";
import { vndToBrlCentavos } from "@/lib/pricing";
import {
  createMailShopOrder,
  getMailShopProducts,
  OtpGmailError,
} from "@/lib/otpgmail-shop";
import { chargeAndRecordShopOrder } from "@/lib/shop-purchase";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const config = await getAppConfig();
  const data = await getMailShopProducts();
  const products = data.products.map((p) => ({
    ...p,
    priceBrlCentavos: vndToBrlCentavos(p.priceVnd, config),
  }));

  const orders = await prisma.shopOrder.findMany({
    where: { userId: session.user.id, kind: "mailshop" },
    orderBy: { createdAt: "desc" },
    take: 30,
  });

  return NextResponse.json({
    products,
    auto: data.auto
      ? {
          ...data.auto,
          priceBrlCentavos: vndToBrlCentavos(data.auto.priceVnd, config),
        }
      : null,
    orders: orders.map((o) => ({
      ...o,
      payload: JSON.parse(o.payloadJson || "{}"),
    })),
  });
}

const buySchema = z.object({
  warehouse: z.number().int().optional(),
  product: z.string().optional(),
  quantity: z.number().int().min(1).max(100).default(1),
});

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  try {
    const body = buySchema.parse(await req.json());
    if (body.warehouse == null && !body.product) {
      return NextResponse.json(
        { error: "Informe warehouse ou product" },
        { status: 400 }
      );
    }

    const config = await getAppConfig();
    const catalog = await getMailShopProducts();
    const product =
      catalog.products.find(
        (p) =>
          (body.product && p.code === body.product) ||
          (body.warehouse != null && p.warehouse === body.warehouse)
      ) ||
      (body.warehouse === 99
        ? {
            warehouse: 99,
            code: "auto",
            name: "Gmail automático",
            priceVnd: catalog.auto?.priceVnd ?? 3300,
            stock: 9999,
            available: true,
            maxQty: 100,
            delivers: [],
          }
        : null);

    if (!product || !product.available) {
      return NextResponse.json({ error: "Produto indisponível" }, { status: 409 });
    }

    const qty = Math.min(body.quantity, product.maxQty || 100);
    const unit = vndToBrlCentavos(product.priceVnd, config);
    const total = unit * qty;
    const idempotencyKey = randomUUID();

    let providerData: Record<string, unknown>;
    try {
      providerData = (await createMailShopOrder({
        warehouse: body.warehouse ?? product.warehouse,
        product: body.product,
        quantity: qty,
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
        kind: "mailshop",
        title: `Gmail temp · ${product.name} ×${qty}`,
        quantity: qty,
        priceBrl: total,
        costVnd: product.priceVnd * qty,
        idempotencyKey,
        providerOrderId: String(providerData.id || ""),
        status: String(providerData.status || "completed"),
        payload: providerData,
      });
      return NextResponse.json({
        order: { ...order, payload: providerData },
      });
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
