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
  nextCodeFee: number | null;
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
    super(error.message || error.code || "OTPGmail error");
    this.status = status;
    this.code = error.code || "PROVIDER_ERROR";
    this.retryable = Boolean(error.retryable);
    this.retryAfterSec = error.retryAfterSec ?? null;
  }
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
    body: JSON.stringify({ orderIds }),
  });
  return json.data;
}

export async function cancelProviderOrder(orderId: string): Promise<ProviderOrder> {
  const json = await providerRequest<{ data: ProviderOrder }>(
    `/v1/orders/${orderId}/cancel`,
    { method: "POST" }
  );
  return json.data;
}

export { OtpGmailError };
