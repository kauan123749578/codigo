const BASE_URL = process.env.OTPGMAIL_BASE_URL || "https://otpgmail.net";

export type OtpItem = { code: string; receivedAt: number };

export type ProviderOrder = {
  orderId: string;
  service: string;
  domain: string;
  email: string;
  status: string;
  price: number;
  otp: OtpItem[];
  codeDeadlineAt: number | null;
  rentExpiresAt: number | null;
  createdAt: number;
  warehouse: number;
  nextCodeFee: { feePriceVnd?: number; freeUntil?: number; hardUntil?: number } | number | null;
  listening: boolean;
  listenUntil: number | null;
  nextCodeBlocked: boolean;
  nextCodeBlockReason: string | null;
};

export type ProviderService = {
  code: string;
  name: string;
  price: number;
  stock: number;
  icloud: { price: number; stock: number } | null;
  offers?: Array<{
    warehouse: number;
    domain: string;
    price: number;
    stock: number;
    maxCodes?: number | null;
    rules?: { windowMinutes?: number; maxCodes?: number | null } | null;
    fee?: { freeHours?: number; paidPct?: number; maxHours?: number | null } | null;
    isDefault?: boolean;
  }>;
};

type ApiError = {
  code?: string;
  message?: string;
  retryable?: boolean;
  retryAfterSec?: number | null;
};

class OtpGmailError extends Error {
  status: number;
  code: string;
  retryable: boolean;
  retryAfterSec: number | null;

  constructor(status: number, error: ApiError) {
    super(customerMessage(error));
    if (error.message && error.message !== this.message) {
      console.warn(`[otpgmail] ${error.code || status}: ${error.message}`);
    }
    this.status = status;
    this.code = error.code || "PROVIDER_ERROR";
    this.retryable = Boolean(error.retryable);
    this.retryAfterSec = error.retryAfterSec ?? null;
  }
}

const UNAVAILABLE = "Serviço temporariamente indisponível. Tente novamente em alguns minutos.";

/** O fornecedor responde em vietnamita; o cliente só vê português. */
function customerMessage(error: ApiError) {
  const code = (error.code || "").toUpperCase();
  const raw = error.message || "";
  if (code.includes("BALANCE") || /số dư|so du|insufficient/i.test(raw)) {
    return UNAVAILABLE;
  }
  if (code.includes("STOCK") || /hết hàng|het hang|out of stock/i.test(raw)) {
    return "Sem estoque no momento. Tente outro país ou serviço.";
  }
  if (code.includes("RATE") || code === "TOO_MANY_REQUESTS") {
    return "Muitas tentativas. Aguarde alguns segundos e tente de novo.";
  }
  if (!raw || /[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i.test(raw)) {
    return UNAVAILABLE;
  }
  return raw;
}

function getApiKey() {
  const key = process.env.OTPGMAIL_API_KEY;
  if (!key) {
    throw new Error("OTPGMAIL_API_KEY não configurada");
  }
  return key;
}

export function hasProviderApiKey() {
  return Boolean(process.env.OTPGMAIL_API_KEY);
}

const READ_TIMEOUT_MS = 8000;

export async function providerRequest<T>(
  path: string,
  options: RequestInit & { idempotencyKey?: string } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${getApiKey()}`,
    Accept: "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };
  if (options.body) headers["Content-Type"] = "application/json";
  if (options.idempotencyKey) headers["Idempotency-Key"] = options.idempotencyKey;
  // leituras (e POSTs com Idempotency-Key) podem ser repetidas sem efeito duplicado
  const retriable = !options.method || options.method === "GET" || Boolean(options.idempotencyKey) || path === "/v1/orders/status";

  // consultas têm prazo; compras não, para não reembolsar um pedido que o fornecedor criou
  const isRead = !options.method || options.method === "GET" || path === "/v1/orders/status";

  for (let attempt = 0; ; attempt++) {
    const started = Date.now();
    let res: Response;
    try {
      res = await fetch(`${BASE_URL}${path}`, {
        ...options,
        headers,
        cache: "no-store",
        signal: options.signal ?? (isRead ? AbortSignal.timeout(READ_TIMEOUT_MS) : undefined),
      });
    } catch (e) {
      console.warn(`[otpgmail] ${path} falhou após ${Date.now() - started}ms`);
      if (!isRead) throw e;
      throw new OtpGmailError(504, { code: "PROVIDER_TIMEOUT", retryable: true });
    }
    if (Date.now() - started > 3000) {
      console.warn(`[otpgmail] ${path} lento: ${Date.now() - started}ms`);
    }

    const json = await res.json().catch(() => ({}));
    if (res.status === 429 && retriable && attempt < 2) {
      const wait = Math.min(Number(res.headers.get("retry-after")) || json.error?.retryAfterSec || 1, 3);
      await new Promise((r) => setTimeout(r, wait * 1000));
      continue;
    }
    if (!res.ok || json.success === false) {
      throw new OtpGmailError(res.status, json.error || { message: res.statusText });
    }
    return json as T;
  }
}

const READ_TTL_MS = 3000;
type CachedRead = { at: number; promise: Promise<unknown> };
const globalReads = globalThis as unknown as { __providerReads?: Map<string, CachedRead> };
const reads = (globalReads.__providerReads ??= new Map<string, CachedRead>());

/**
 * Junta leituras repetidas do mesmo pedido (vários polls ao mesmo tempo) numa única chamada
 * ao fornecedor por alguns segundos, para não estourar o limite por minuto da chave.
 */
export function cachedProviderRead<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const hit = reads.get(key);
  if (hit && now - hit.at < READ_TTL_MS) return hit.promise as Promise<T>;
  if (reads.size > 5000) {
    for (const [k, v] of reads) if (now - v.at >= READ_TTL_MS) reads.delete(k);
  }
  const promise = fn();
  reads.set(key, { at: now, promise });
  promise.catch(() => reads.delete(key));
  return promise;
}

export function invalidateProviderRead(key: string) {
  reads.delete(key);
}

export async function getProviderBalance(): Promise<number> {
  const json = await providerRequest<{ data: { balance: number } }>("/v1/balance");
  return json.data.balance;
}

export async function getProviderServices(): Promise<ProviderService[]> {
  const json = await providerRequest<{ data: ProviderService[] }>("/v1/services");
  return json.data;
}

export async function createProviderOrders(input: {
  service: string;
  quantity?: number;
  domain?: "gmail.com" | "icloud.com" | "gmx.com";
  warehouse?: number;
  idempotencyKey: string;
}): Promise<{ orders: ProviderOrder[]; partial?: unknown }> {
  const json = await providerRequest<{ data: ProviderOrder[]; partial?: unknown }>(
    "/v1/orders",
    {
      method: "POST",
      body: JSON.stringify({
        service: input.service,
        quantity: input.quantity ?? 1,
        domain: input.domain ?? "gmail.com",
        warehouse: input.warehouse ?? 99,
      }),
      idempotencyKey: input.idempotencyKey,
    }
  );
  return { orders: json.data, partial: json.partial };
}

export async function getProviderOrder(orderId: string): Promise<ProviderOrder> {
  return cachedProviderRead(`mail:${orderId}`, async () => {
    const json = await providerRequest<{ data: ProviderOrder }>(`/v1/orders/${orderId}`);
    return json.data;
  });
}

export async function getProviderOrdersStatus(
  orderIds: string[]
): Promise<ProviderOrder[]> {
  const json = await providerRequest<{ data: ProviderOrder[] }>("/v1/orders/status", {
    method: "POST",
    body: JSON.stringify({ ids: orderIds }),
  });
  return json.data;
}

/** Pede para a caixa esperar um novo código. Nunca envia confirmFee: não gera cobrança. */
export async function requestProviderNextCode(orderId: string): Promise<ProviderOrder> {
  const json = await providerRequest<{ data: { order: ProviderOrder } }>(
    `/v1/orders/${orderId}/next-code`,
    { method: "POST", body: JSON.stringify({}) }
  );
  invalidateProviderRead(`mail:${orderId}`);
  return json.data.order;
}

export async function cancelProviderOrder(orderId: string): Promise<ProviderOrder> {
  invalidateProviderRead(`mail:${orderId}`);
  const json = await providerRequest<{ data: ProviderOrder }>(
    `/v1/orders/${orderId}/cancel`,
    { method: "POST" }
  );
  return json.data;
}

export { OtpGmailError };
