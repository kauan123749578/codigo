import { z } from "zod";
import { apiErr, apiOk, isApiUser, requireApiUser } from "@/lib/api-v1";
import { serializePhoneOrder } from "@/lib/phone-api";
import { syncOpenPhoneOrders } from "@/lib/phone-orders";
import { buyPhoneNumber } from "@/lib/phone-purchase";
import { prisma } from "@/lib/prisma";

const createSchema = z.object({
  service: z.string().min(1),
  country: z.string().min(2).transform((v) => v.toUpperCase()),
  provider: z.string().optional(),
});

const listSchema = z.object({
  status: z.enum(["pending", "waiting", "received", "completed", "cancelled", "expired", "failed"]).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional().default(50),
  offset: z.coerce.number().int().min(0).optional().default(0),
});

/** Lista números alugados (sincroniza os abertos com o fornecedor). */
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
    return apiErr("VALIDATION_ERROR", 400, { message: "Parâmetros inválidos", details: parsed.error.flatten() });
  }

  await syncOpenPhoneOrders(user.id);
  const { status, limit, offset } = parsed.data;
  const where = { userId: user.id, kind: "phone", ...(status ? { status } : {}) };
  const [orders, total] = await Promise.all([
    prisma.shopOrder.findMany({ where, orderBy: { createdAt: "desc" }, take: limit, skip: offset }),
    prisma.shopOrder.count({ where }),
  ]);

  return apiOk({
    items: orders.map(serializePhoneOrder),
    total,
    limit,
    offset,
    nextOffset: offset + orders.length < total ? offset + orders.length : null,
  });
}

// bloqueia dois POSTs simultâneos com a mesma chave (cobraria duas vezes)
const inFlight = new Set<string>();

/** Aluga um número virtual para receber SMS. */
export async function POST(req: Request) {
  const user = await requireApiUser(req);
  if (!isApiUser(user)) return user;

  const header = req.headers.get("idempotency-key")?.trim();
  if (!header) {
    return apiErr("VALIDATION_ERROR", 400, { message: "Header Idempotency-Key é obrigatório" });
  }
  const idempotencyKey = `api:${user.id}:${header}`.slice(0, 190);

  if (inFlight.has(idempotencyKey)) {
    return apiErr("IDEMPOTENCY_IN_PROGRESS", 409, {
      message: "Pedido com esta Idempotency-Key ainda em andamento",
      retryable: true,
      retryAfterSec: 3,
    });
  }
  inFlight.add(idempotencyKey);
  try {
    return await purchase(req, user.id, idempotencyKey);
  } finally {
    inFlight.delete(idempotencyKey);
  }
}

async function purchase(req: Request, userId: string, idempotencyKey: string) {

  const existing = await prisma.shopOrder.findFirst({ where: { userId, idempotencyKey } });
  if (existing) return apiOk(serializePhoneOrder(existing));

  const parsed = createSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return apiErr("VALIDATION_ERROR", 400, { message: "Body inválido", details: parsed.error.flatten() });
  }

  try {
    const result = await buyPhoneNumber(userId, parsed.data, idempotencyKey);
    if (!result.ok) {
      return apiErr(result.code, result.status, {
        message: result.message,
        retryable: result.retryable ?? false,
        retryAfterSec: result.retryable ? 5 : null,
      });
    }
    return apiOk(serializePhoneOrder(result.order));
  } catch {
    return apiErr("PROVIDER_ERROR", 500, { message: "Erro interno", retryable: true, retryAfterSec: 3 });
  }
}
