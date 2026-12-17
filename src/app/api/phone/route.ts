import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { getAppConfig } from "@/lib/config";
import { vndToBrlCentavos } from "@/lib/pricing";
import {
  createPhoneOrder,
  getPhoneCountries,
  getPhoneServices,
  OtpGmailError,
} from "@/lib/otpgmail-shop";
import { chargeAndRecordShopOrder } from "@/lib/shop-purchase";
import { prisma } from "@/lib/prisma";

export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const service = searchParams.get("service");
  const q = searchParams.get("q") || undefined;
  const config = await getAppConfig();

  if (service) {
    const data = await getPhoneCountries(service);
    return NextResponse.json({
      service: {
        ...data.service,
        fromPriceBrlCentavos: data.service.fromPriceVnd
          ? vndToBrlCentavos(data.service.fromPriceVnd, config)
          : null,
      },
      countries: data.countries.map((c) => ({
        ...c,
        priceBrlCentavos: vndToBrlCentavos(c.priceVnd, config),
      })),
    });
  }

  const services = await getPhoneServices(q);
  const orders = await prisma.shopOrder.findMany({
    where: { userId: session.user.id, kind: "phone" },
    orderBy: { createdAt: "desc" },
    take: 40,
  });

  return NextResponse.json({
    services: services.map((s) => ({
      ...s,
      fromPriceBrlCentavos: s.fromPriceVnd
        ? vndToBrlCentavos(s.fromPriceVnd, config)
        : null,
    })),
    orders: orders.map((o) => ({
      ...o,
      payload: JSON.parse(o.payloadJson || "{}"),
    })),
  });
}

const buySchema = z.object({
  service: z.string().min(1),
  country: z.string().min(2),
  maxPriceVnd: z.number().int().positive().optional(),
  quantity: z.number().int().min(1).max(20).default(1),
});

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  try {
    const body = buySchema.parse(await req.json());
    const config = await getAppConfig();
    const countries = await getPhoneCountries(body.service);
    const country = countries.countries.find((c) => c.iso === body.country);
    if (!country) {
      return NextResponse.json({ error: "País indisponível" }, { status: 404 });
    }

    const qty = body.quantity;
    const unit = vndToBrlCentavos(country.priceVnd, config);
    const total = unit * qty;
    const idempotencyKey = randomUUID();

    let providerData: Record<string, unknown> | Record<string, unknown>[];
    try {
      providerData = await createPhoneOrder({
        service: body.service,
        country: body.country,
        maxPriceVnd: body.maxPriceVnd ?? country.priceVnd,
        quantity: qty,
        idempotencyKey,
      });
    } catch (e) {
      if (e instanceof OtpGmailError) {
        return NextResponse.json({ error: e.message }, { status: e.status || 502 });
      }
      throw e;
    }

    const first = Array.isArray(providerData) ? providerData[0] : providerData;
    try {
      const order = await chargeAndRecordShopOrder({
        userId: session.user.id,
        kind: "phone",
        title: `SMS · ${countries.service.name} · ${country.name} ×${qty}`,
        quantity: qty,
        priceBrl: total,
        costVnd: country.priceVnd * qty,
        idempotencyKey,
        providerOrderId: String((first as { id?: string })?.id || ""),
        status: String((first as { status?: string })?.status || "waiting"),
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
    return NextResponse.json({ error: "Falha no aluguel" }, { status: 500 });
  }
}
