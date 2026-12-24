import type { ShopOrder } from "@prisma/client";
import { isProduction } from "./env";
import { getAppConfig } from "./config";
import { smsPriceCentavos } from "./pricing";
import {
  createPhoneOrder,
  getPhoneCountries,
  getPhoneProviders,
  OtpGmailError,
  type ProviderPhoneOrder,
} from "./otpgmail-shop";
import { creditWallet, debitWallet } from "./wallet";
import { applyPhoneState } from "./phone-orders";
import { prisma } from "./prisma";
import { isMaintenance, MAINTENANCE_MESSAGE } from "./maintenance";

export type PhonePurchaseInput = {
  service: string;
  country: string;
  provider?: string;
};

export type PhonePurchaseResult =
  | { ok: true; order: ShopOrder; remote: ProviderPhoneOrder }
  | { ok: false; status: number; code: string; message: string; retryable?: boolean };

/**
 * Cobra o saldo, aluga o número no fornecedor e grava o pedido.
 * Devolve o saldo se o fornecedor falhar.
 */
export async function buyPhoneNumber(
  userId: string,
  input: PhonePurchaseInput,
  idempotencyKey: string
): Promise<PhonePurchaseResult> {
  if (isMaintenance()) {
    return { ok: false, status: 503, code: "MAINTENANCE", message: MAINTENANCE_MESSAGE };
  }
  if (!process.env.OTPGMAIL_API_KEY && isProduction()) {
    return { ok: false, status: 503, code: "PROVIDER_UNAVAILABLE", message: "Serviço temporariamente indisponível" };
  }
  const config = await getAppConfig();
  const countries = await getPhoneCountries(input.service);
  const country = countries.countries.find((c) => c.iso === input.country);
  if (!country) {
    return { ok: false, status: 404, code: "COUNTRY_UNAVAILABLE", message: "País indisponível" };
  }

  let costVnd = country.priceVnd;
  if (input.provider) {
    const providers = await getPhoneProviders(input.service, input.country);
    const provider = providers.find((p) => p.key === input.provider);
    if (!provider) {
      return {
        ok: false,
        status: 409,
        code: "PROVIDER_UNAVAILABLE",
        message: "Opção indisponível, escolha outra",
        retryable: true,
      };
    }
    costVnd = provider.priceVnd;
  }

  const price = smsPriceCentavos(costVnd, config);
  const title = `SMS · ${countries.service.name} · ${country.name}`;

  try {
    await debitWallet({
      userId,
      amount: price,
      type: "purchase",
      description: title,
      referenceId: idempotencyKey,
    });
  } catch {
    return { ok: false, status: 402, code: "INSUFFICIENT_BALANCE", message: "Saldo insuficiente" };
  }

  let providerData: Record<string, unknown> | Record<string, unknown>[];
  try {
    providerData = await createPhoneOrder({
      service: input.service,
      country: input.country,
      provider: input.provider,
      maxPriceVnd: costVnd,
      quantity: 1,
      idempotencyKey,
    });
  } catch (e) {
    await creditWallet({
      userId,
      amount: price,
      type: "refund",
      description: `Reembolso — falha ao alugar número (${title})`,
      referenceId: idempotencyKey,
    });
    if (e instanceof OtpGmailError) {
      return {
        ok: false,
        status: e.status || 502,
        code: e.code || "PROVIDER_ERROR",
        message: e.message,
        retryable: e.retryable,
      };
    }
    throw e;
  }

  const first = (Array.isArray(providerData) ? providerData[0] : providerData) as ProviderPhoneOrder & {
    id?: string;
  };
  const created = await prisma.shopOrder.create({
    data: {
      userId,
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
  const remote = { ...first, status: String(first?.status || "pending") } as ProviderPhoneOrder;
  await applyPhoneState(created, remote);
  const order = (await prisma.shopOrder.findUnique({ where: { id: created.id } })) ?? created;
  return { ok: true, order, remote };
}
