import { z } from "zod";
import { isProduction } from "@/lib/env";
import { apiErr, apiOk, isApiUser, requireApiUser, serializeOrder } from "@/lib/api-v1";
import { getCatalogServices } from "@/lib/services-catalog";
import { createProviderOrders, OtpGmailError } from "@/lib/otpgmail";
import { creditWallet, debitWallet } from "@/lib/wallet";
import { prisma } from "@/lib/prisma";
import { isMaintenance, MAINTENANCE_MESSAGE } from "@/lib/maintenance";

const createSchema = z.object({
  service: z.string().min(1),
  quantity: z.number().int().min(1).max(50).optional().default(1),
  domain: z.enum(["gmail.com", "icloud.com"]).optional().default("gmail.com"),
});

const listSchema = z.object({
  status: z
    .enum(["waiting_code", "completed", "cancelled", "expired"])
    .optional(),
  limit: z.coerce.number().int().min(1).max(200).optional().default(50),
  offset: z.coerce.number().int().min(0).optional().default(0),
});

/** Lista pedidos (dados locais — use POST /orders/status para sincronizar OTP). */
export async function GET(req: Request) {
  const user = await requireApiUser(req);
  if (!isApiUser(user)) return user;

  const url = new URL(req.url);
  const parsed = listSchema.safeParse({
    status: url.searchParams.get("status") || undefined,
    limit: url.searchParams.get("limit") || undefined,
    offset: url.searchParams.get("offset") || undefined,
  });
  if (!parsed.success) {
    return apiErr("VALIDATION_ERROR", 400, {
      message: "Parâmetros inválidos",
      details: parsed.error.flatten(),
    });
  }

  const { status, limit, offset } = parsed.data;
  const [orders, total] = await Promise.all([
    prisma.order.findMany({
      where: { userId: user.id, ...(status ? { status } : {}) },
      orderBy: { createdAt: "desc" },
      take: limit,
      skip: offset,
    }),
    prisma.order.count({
      where: { userId: user.id, ...(status ? { status } : {}) },
    }),
  ]);

  return apiOk({
    items: orders.map(serializeOrder),
    total,
    limit,
    offset,
    nextOffset: offset + orders.length < total ? offset + orders.length : null,
  });
}

/** Aluga caixa(s) Gmail/iCloud para receber OTP. */
export async function POST(req: Request) {
  const user = await requireApiUser(req);
  if (!isApiUser(user)) return user;
  if (isMaintenance()) {
    return apiErr("MAINTENANCE", 503, { message: MAINTENANCE_MESSAGE, retryable: false });
  }
  if (!process.env.OTPGMAIL_API_KEY && isProduction()) {
    return apiErr("PROVIDER_UNAVAILABLE", 503, { message: "Serviço temporariamente indisponível", retryable: true });
  }

  const idempotencyKey = req.headers.get("idempotency-key")?.trim();
  if (!idempotencyKey) {
    return apiErr("VALIDATION_ERROR", 400, {
      message: "Header Idempotency-Key é obrigatório",
    });
  }

  // Replay idempotente: mesma chave ⇒ mesmos pedidos
  const existing = await prisma.order.findMany({
    where: {
      userId: user.id,
      idempotencyKey: { startsWith: `${idempotencyKey}:` },
    },
    orderBy: { createdAt: "asc" },
  });
  if (existing.length > 0) {
    return apiOk(existing.map(serializeOrder));
  }

  try {
    const body = createSchema.parse(await req.json());
    const catalog = await getCatalogServices();
    const service = catalog.find((s) => s.code === body.service);
    if (!service) {
      return apiErr("SERVICE_DISABLED", 400, {
        message: "Serviço não encontrado ou desativado",
      });
    }

    const offer = body.domain === "icloud.com" ? service.icloud : service.gmail;
    if (!offer) {
      return apiErr("DOMAIN_UNAVAILABLE", 400, {
        message: `Domínio ${body.domain} indisponível para este serviço`,
      });
    }
    if (!offer.available || offer.stock <= 0) {
      return apiErr("OUT_OF_STOCK", 409, {
        message: "Sem estoque no momento",
        retryable: true,
        retryAfterSec: 5,
      });
    }

    const unit = offer.priceBrlCentavos;
    const total = unit * body.quantity;

    try {
      await debitWallet({
        userId: user.id,
        amount: total,
        type: "purchase",
        description: `API ${body.quantity}x ${service.name} (${body.domain})`,
        referenceId: idempotencyKey,
      });
    } catch {
      return apiErr("INSUFFICIENT_BALANCE", 402, {
        message: "Saldo insuficiente",
      });
    }

    let providerOrders;
    try {
      if (!process.env.OTPGMAIL_API_KEY) {
        providerOrders = Array.from({ length: body.quantity }, (_, i) => ({
          orderId: `demo_${idempotencyKey}_${i}`,
          service: body.service,
          domain: body.domain,
          email: `api${Date.now()}${i}@${body.domain === "icloud.com" ? "icloud.com" : "gmail.com"}`,
          status: "waiting_code",
          price: offer.priceVnd,
          otp: [] as Array<{ code: string; receivedAt: number }>,
          codeDeadlineAt: Math.floor(Date.now() / 1000) + 1500,
          rentExpiresAt: Math.floor(Date.now() / 1000) + 86400,
          createdAt: Math.floor(Date.now() / 1000),
          warehouse: 99,
          nextCodeFee: null,
          listening: false,
          listenUntil: null,
          nextCodeBlocked: false,
          nextCodeBlockReason: null,
        }));
      } else {
        const res = await createProviderOrders({
          service: body.service,
          quantity: body.quantity,
          domain: body.domain,
          warehouse: 99,
          idempotencyKey,
        });
        providerOrders = res.orders;
      }
    } catch (e) {
      await creditWallet({
        userId: user.id,
        amount: total,
        type: "refund",
        description: "Reembolso API — falha fornecedor",
        referenceId: idempotencyKey,
      });
      const code = e instanceof OtpGmailError ? e.code : "PROVIDER_ERROR";
      const retryable = e instanceof OtpGmailError ? e.retryable : true;
      return apiErr(code, 502, {
        message: e instanceof Error ? e.message : "Erro no fornecedor",
        retryable,
        retryAfterSec: e instanceof OtpGmailError ? e.retryAfterSec : 5,
      });
    }

    const delivered = providerOrders.length;
    if (delivered < body.quantity) {
      const unused = (body.quantity - delivered) * unit;
      if (unused > 0) {
        await creditWallet({
          userId: user.id,
          amount: unused,
          type: "refund",
          description: `Reembolso parcial API (${body.quantity - delivered} não entregues)`,
          referenceId: `${idempotencyKey}:partial`,
        });
      }
    }

    const data = [];
    for (const po of providerOrders) {
      const order = await prisma.order.create({
        data: {
          userId: user.id,
          providerOrderId: po.orderId,
          serviceCode: body.service,
          serviceName: service.name,
          domain: po.domain || body.domain,
          email: po.email,
          status: po.status || "waiting_code",
          otpJson: JSON.stringify(po.otp || []),
          costVnd: po.price,
          priceBrl: unit,
          warehouse: po.warehouse ?? 99,
          codeDeadlineAt: po.codeDeadlineAt
            ? new Date(po.codeDeadlineAt * 1000)
            : null,
          rentExpiresAt: po.rentExpiresAt
            ? new Date(po.rentExpiresAt * 1000)
            : null,
          idempotencyKey: `${idempotencyKey}:${po.orderId}`,
        },
      });
      data.push(serializeOrder(order));
    }

    const partial =
      delivered < body.quantity
        ? {
            requested: body.quantity,
            delivered,
            missing: body.quantity - delivered,
            reason: {
              code: "NO_MAILS_AVAILABLE",
              message: "Estoque esgotou no meio da alocação",
              retryable: true,
              retryAfterSec: 5,
            },
          }
        : undefined;

    return apiOk(data, { partial });
  } catch (e) {
    if (e instanceof z.ZodError) {
      return apiErr("VALIDATION_ERROR", 400, {
        message: "Body inválido",
        details: e.flatten(),
      });
    }
    return apiErr("PROVIDER_ERROR", 500, {
      message: "Erro interno",
      retryable: true,
      retryAfterSec: 3,
    });
  }
}
