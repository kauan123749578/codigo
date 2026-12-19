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

  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers,
    cache: "no-store",
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) {
    throw new OtpGmailError(res.status, json.error || { message: res.statusText });
  }
  return json as T;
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
  const json = await providerRequest<{ data: ProviderOrder }>(`/v1/orders/${orderId}`);
  return json.data;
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
  return json.data.order;
}

export async function cancelProviderOrder(orderId: string): Promise<ProviderOrder> {
  const json = await providerRequest<{ data: ProviderOrder }>(
    `/v1/orders/${orderId}/cancel`,
    { method: "POST" }
  );
  return json.data;
}

export { OtpGmailError };
