import type { ShopOrder } from "@prisma/client";
import { getPhoneOrder, type ProviderPhoneOrder } from "./otpgmail-shop";
import { applyPhoneState } from "./phone-orders";
import { prisma } from "./prisma";

const OPEN = ["pending", "waiting", "received"];

type PhonePayload = {
  phone?: string | null;
  code?: string | null;
  codes?: string[];
  canCancel?: boolean;
  canRequestNextCode?: boolean;
  waitingNextCode?: boolean;
  service?: { code?: string; name?: string };
  country?: { iso?: string; name?: string; callingCode?: string };
  expiresAt?: number | null;
};

export function serializePhoneOrder(order: ShopOrder) {
  let p: PhonePayload = {};
  try {
    p = JSON.parse(order.payloadJson || "{}");
  } catch {
    p = {};
  }
  const [, titleService, titleCountry] = order.title.split(" · ");
  const codes = p.codes?.length ? p.codes : p.code ? [p.code] : [];
  return {
    orderId: order.id,
    service: p.service?.code ?? null,
    serviceName: p.service?.name || titleService || null,
    country: {
      iso: p.country?.iso ?? null,
      name: p.country?.name || titleCountry || null,
      callingCode: p.country?.callingCode ?? null,
    },
    phone: p.phone ?? null,
    status: order.status,
    code: codes.length ? codes[codes.length - 1] : null,
    codes,
    canCancel: OPEN.includes(order.status) && order.status !== "received" && p.canCancel !== false,
    canRequestNextCode: order.status === "received" && Boolean(p.canRequestNextCode),
    waitingNextCode: Boolean(p.waitingNextCode),
    price: order.priceBrl / 100,
    currency: "BRL" as const,
    expiresAt: p.expiresAt ?? null,
    createdAt: Math.floor(order.createdAt.getTime() / 1000),
  };
}

/** Atualiza um número aberto com o fornecedor antes de responder. */
export async function refreshPhoneOrder(order: ShopOrder): Promise<ShopOrder> {
  if (!OPEN.includes(order.status) || !order.providerOrderId || order.providerOrderId.startsWith("ph-demo-")) {
    return order;
  }
  try {
    const remote = await getPhoneOrder(order.providerOrderId);
    if (remote) await applyPhoneState(order, remote as ProviderPhoneOrder);
  } catch {
    return order;
  }
  return (await prisma.shopOrder.findUnique({ where: { id: order.id } })) ?? order;
}

export async function findUserPhoneOrder(userId: string, id: string) {
  return prisma.shopOrder.findFirst({ where: { id, userId, kind: "phone" } });
}
