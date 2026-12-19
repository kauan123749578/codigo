import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { getAppConfig } from "@/lib/config";
import { smsPriceCentavos } from "@/lib/pricing";
import { getPhoneCountries, getPhoneProviders, getPhoneServices } from "@/lib/otpgmail-shop";
import { publicPhonePayload, syncOpenPhoneOrders } from "@/lib/phone-orders";
import { buyPhoneNumber } from "@/lib/phone-purchase";
import { prisma } from "@/lib/prisma";
import { stripCost } from "@/lib/strip-cost";

export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const service = searchParams.get("service");
  const country = searchParams.get("country");
  const q = searchParams.get("q") || undefined;
  const config = await getAppConfig();

  if (service && country) {
    const providers = await getPhoneProviders(service, country);
    return NextResponse.json(stripCost({
      providers: providers.map((p) => ({
        ...p,
        priceBrlCentavos: smsPriceCentavos(p.priceVnd, config),
      })),
    }));
  }

  if (service) {
    const data = await getPhoneCountries(service);
    return NextResponse.json(stripCost({
      service: {
        ...data.service,
        fromPriceBrlCentavos: data.service.fromPriceVnd
          ? smsPriceCentavos(data.service.fromPriceVnd, config)
          : null,
      },
      countries: data.countries.map((c) => ({
        ...c,
        priceBrlCentavos: smsPriceCentavos(c.priceVnd, config),
      })),
    }));
  }

  if (searchParams.get("orders") === "1") {
    await syncOpenPhoneOrders(session.user.id);
    return NextResponse.json({ orders: await listOrders(session.user.id) });
  }

  const [services] = await Promise.all([
    getPhoneServices(q),
    syncOpenPhoneOrders(session.user.id),
  ]);

  return NextResponse.json(stripCost({
    services: services.map((s) => ({
      ...s,
      fromPriceBrlCentavos: s.fromPriceVnd
        ? smsPriceCentavos(s.fromPriceVnd, config)
        : null,
    })),
    orders: await listOrders(session.user.id),
  }));
}

async function listOrders(userId: string) {
  const orders = await prisma.shopOrder.findMany({
    where: { userId, kind: "phone" },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return orders.map((o) => ({
    id: o.id,
    title: o.title,
    status: o.status,
    priceBrl: o.priceBrl,
    createdAt: o.createdAt.toISOString(),
    payload: publicPhonePayload(JSON.parse(o.payloadJson || "{}")),
  }));
}

const buySchema = z.object({
  service: z.string().min(1),
  country: z.string().min(2),
  provider: z.string().optional(),
  maxPriceVnd: z.number().int().positive().optional(),
});

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  try {
    const body = buySchema.parse(await req.json());
    const result = await buyPhoneNumber(
      session.user.id,
      { service: body.service, country: body.country, provider: body.provider },
      randomUUID()
    );
    if (!result.ok) {
      return NextResponse.json({ error: result.message }, { status: result.status });
    }
    return NextResponse.json({
      order: {
        id: result.order.id,
        title: result.order.title,
        status: result.remote.status,
        priceBrl: result.order.priceBrl,
        createdAt: result.order.createdAt,
        payload: publicPhonePayload(result.remote),
      },
    });
  } catch (e) {
    if (e instanceof z.ZodError) {
      return NextResponse.json({ error: "Dados inválidos" }, { status: 400 });
    }
    console.error(e);
    return NextResponse.json({ error: "Falha no aluguel" }, { status: 500 });
  }
}
