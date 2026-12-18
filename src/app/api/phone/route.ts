import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { getAppConfig } from "@/lib/config";
import { vndToBrlCentavos } from "@/lib/pricing";
import {
  createPhoneOrder,
  getPhoneCountries,
  getPhoneProviders,
  getPhoneServices,
  OtpGmailError,
  type ProviderPhoneOrder,
} from "@/lib/otpgmail-shop";
import { creditWallet, debitWallet } from "@/lib/wallet";
import { applyPhoneState, syncOpenPhoneOrders } from "@/lib/phone-orders";
import { prisma } from "@/lib/prisma";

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
    return NextResponse.json({
      providers: providers.map((p) => ({
        ...p,
        priceBrlCentavos: vndToBrlCentavos(p.priceVnd, config),
      })),
    });
  }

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

  if (searchParams.get("orders") === "1") {
    await syncOpenPhoneOrders(session.user.id);
    return NextResponse.json({ orders: await listOrders(session.user.id) });
  }

  const [services] = await Promise.all([
    getPhoneServices(q),
    syncOpenPhoneOrders(session.user.id),
  ]);

  return NextResponse.json({
    services: services.map((s) => ({
      ...s,
      fromPriceBrlCentavos: s.fromPriceVnd
        ? vndToBrlCentavos(s.fromPriceVnd, config)
        : null,
    })),
    orders: await listOrders(session.user.id),
  });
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
    payload: JSON.parse(o.payloadJson || "{}"),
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
    const config = await getAppConfig();
    const countries = await getPhoneCountries(body.service);
    const country = countries.countries.find((c) => c.iso === body.country);
    if (!country) {
      return NextResponse.json({ error: "País indisponível" }, { status: 404 });
    }

    let costVnd = country.priceVnd;
    if (body.provider) {
      const providers = await getPhoneProviders(body.service, body.country);
      const provider = providers.find((p) => p.key === body.provider);
      if (!provider) {
        return NextResponse.json({ error: "Opção indisponível, escolha outra" }, { status: 409 });
      }
      costVnd = provider.priceVnd;
    }

    const price = vndToBrlCentavos(costVnd, config);
    const title = `SMS · ${countries.service.name} · ${country.name}`;
    const idempotencyKey = randomUUID();

    try {
      await debitWallet({
        userId: session.user.id,
        amount: price,
        type: "purchase",
        description: title,
        referenceId: idempotencyKey,
      });
    } catch {
      return NextResponse.json({ error: "Saldo insuficiente" }, { status: 402 });
    }

    let providerData: Record<string, unknown> | Record<string, unknown>[];
    try {
      providerData = await createPhoneOrder({
        service: body.service,
        country: body.country,
        provider: body.provider,
        maxPriceVnd: costVnd,
        quantity: 1,
        idempotencyKey,
      });
    } catch (e) {
      await creditWallet({
        userId: session.user.id,
        amount: price,
        type: "refund",
        description: `Reembolso — falha ao alugar número (${title})`,
        referenceId: idempotencyKey,
      });
      if (e instanceof OtpGmailError) {
        return NextResponse.json({ error: e.message }, { status: e.status || 502 });
      }
      throw e;
    }

    const first = (Array.isArray(providerData) ? providerData[0] : providerData) as {
      id?: string;
      status?: string;
    };
    const order = await prisma.shopOrder.create({
      data: {
        userId: session.user.id,
        kind: "phone",
        title,
        quantity: 1,
        priceBrl: price,
        costVnd,
        idempotencyKey,
        providerOrderId: String(first?.id || ""),
        status: "pending",
        payloadJson: "{}",
      },
    });
    await applyPhoneState(order, {
      ...(first as ProviderPhoneOrder),
      status: String(first?.status || "pending"),
    });
    return NextResponse.json({ order: { ...order, status: first?.status, payload: first } });
  } catch (e) {
    if (e instanceof z.ZodError) {
      return NextResponse.json({ error: "Dados inválidos" }, { status: 400 });
    }
    console.error(e);
    return NextResponse.json({ error: "Falha no aluguel" }, { status: 500 });
  }
}
