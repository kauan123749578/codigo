import { NextResponse } from "next/server";
import type { Order, User } from "@prisma/client";
import { authenticateApiKey } from "@/lib/api-auth";
import { getProviderOrder, getProviderOrdersStatus } from "@/lib/otpgmail";
import { prisma } from "@/lib/prisma";

export type ApiErrorBody = {
  code: string;
  message?: string;
  retryable?: boolean;
  retryAfterSec?: number | null;
  details?: unknown;
};

export type PublicOrder = {
  orderId: string;
  service: string;
  serviceName: string;
  domain: string;
  email: string | null;
  status: string;
  price: number;
  currency: "BRL";
  otp: Array<{ code: string; receivedAt: number }>;
  warehouse: number | null;
  codeDeadlineAt: number | null;
  rentExpiresAt: number | null;
  createdAt: number;
};

export function apiOk<T>(data: T, init?: { status?: number; partial?: unknown }) {
  const body: Record<string, unknown> = { success: true, data };
  if (init?.partial !== undefined) body.partial = init.partial;
  return NextResponse.json(body, { status: init?.status ?? 200 });
}

export function apiErr(
  code: string,
  status: number,
  extra?: Omit<ApiErrorBody, "code">
) {
  return NextResponse.json(
    {
      success: false,
      error: {
        code,
        message: extra?.message,
        retryable: extra?.retryable ?? false,
        retryAfterSec: extra?.retryAfterSec ?? null,
        details: extra?.details,
      },
    },
    { status }
  );
}

export async function requireApiUser(req: Request): Promise<User | NextResponse> {
  const user = await authenticateApiKey(req);
  if (!user) return apiErr("UNAUTHORIZED", 401, { message: "API key inválida ou ausente" });
  return user;
}

export function isApiUser(value: User | NextResponse): value is User {
  return !(value instanceof NextResponse);
}

export function serializeOrder(order: Order): PublicOrder {
  return {
    orderId: order.id,
    service: order.serviceCode,
    serviceName: order.serviceName,
    domain: order.domain,
    email: order.email,
    status: order.status,
    price: order.priceBrl / 100,
    currency: "BRL",
    otp: JSON.parse(order.otpJson || "[]"),
    warehouse: order.warehouse,
    codeDeadlineAt: order.codeDeadlineAt
      ? Math.floor(order.codeDeadlineAt.getTime() / 1000)
      : null,
    rentExpiresAt: order.rentExpiresAt
      ? Math.floor(order.rentExpiresAt.getTime() / 1000)
      : null,
    createdAt: Math.floor(order.createdAt.getTime() / 1000),
  };
}

async function applyDemoOtp(order: Order): Promise<Order> {
  if (!order.providerOrderId.startsWith("demo_")) return order;
  if (order.status !== "waiting_code") return order;
  const age = Date.now() - order.createdAt.getTime();
  if (age <= 8000) return order;
  const otp = [
    {
      code: String(100000 + Math.floor(Math.random() * 900000)),
      receivedAt: Math.floor(Date.now() / 1000),
    },
  ];
  return prisma.order.update({
    where: { id: order.id },
    data: { status: "completed", otpJson: JSON.stringify(otp) },
  });
}

async function syncOneFromProvider(order: Order): Promise<Order> {
  if (order.status !== "waiting_code") return order;
  if (!process.env.OTPGMAIL_API_KEY) return applyDemoOtp(order);
  if (order.providerOrderId.startsWith("demo_")) return applyDemoOtp(order);

  try {
    const remote = await getProviderOrder(order.providerOrderId);
    return prisma.order.update({
      where: { id: order.id },
      data: {
        status: remote.status,
        email: remote.email || order.email,
        otpJson: JSON.stringify(remote.otp || []),
        codeDeadlineAt: remote.codeDeadlineAt
          ? new Date(remote.codeDeadlineAt * 1000)
          : order.codeDeadlineAt,
        rentExpiresAt: remote.rentExpiresAt
          ? new Date(remote.rentExpiresAt * 1000)
          : order.rentExpiresAt,
      },
    });
  } catch {
    return order;
  }
}

export async function refreshOrder(order: Order): Promise<Order> {
  return syncOneFromProvider(order);
}

export async function refreshOrders(orders: Order[]): Promise<Order[]> {
  const waiting = orders.filter(
    (o) =>
      o.status === "waiting_code" &&
      process.env.OTPGMAIL_API_KEY &&
      !o.providerOrderId.startsWith("demo_")
  );

  if (waiting.length > 0) {
    try {
      const remotes = await getProviderOrdersStatus(
        waiting.map((o) => o.providerOrderId)
      );
      const byProvider = new Map(remotes.map((r) => [r.orderId, r]));
      await Promise.all(
        waiting.map(async (order) => {
          const remote = byProvider.get(order.providerOrderId);
          if (!remote) return;
          await prisma.order.update({
            where: { id: order.id },
            data: {
              status: remote.status,
              email: remote.email || order.email,
              otpJson: JSON.stringify(remote.otp || []),
              codeDeadlineAt: remote.codeDeadlineAt
                ? new Date(remote.codeDeadlineAt * 1000)
                : order.codeDeadlineAt,
              rentExpiresAt: remote.rentExpiresAt
                ? new Date(remote.rentExpiresAt * 1000)
                : order.rentExpiresAt,
            },
          });
        })
      );
    } catch {
      // keep local on provider failure
    }
  }

  const refreshed = await prisma.order.findMany({
    where: { id: { in: orders.map((o) => o.id) } },
  });
  const byId = new Map(refreshed.map((o) => [o.id, o]));

  const out: Order[] = [];
  for (const original of orders) {
    let current = byId.get(original.id) || original;
    current = await applyDemoOtp(current);
    out.push(current);
  }
  return out;
}
