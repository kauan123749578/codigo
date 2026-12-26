import { createHmac, timingSafeEqual } from "crypto";

const BASE_URL = (process.env.TICHUPAY_BASE_URL || "https://tichupay.com").replace(/\/$/, "");

export type TichuPixStatus = "pending" | "paid" | "expired" | "cancelled";

export type TichuPix = {
  id: string;
  txid: string;
  externalId: string | null;
  status: TichuPixStatus;
  amountReais: number;
  pixCopyPaste: string | null;
  qrCodeBase64: string | null;
  expiresAt: string | null;
};

export function hasTichuPay() {
  return Boolean(process.env.TICHUPAY_API_KEY);
}

function apiKey() {
  const key = process.env.TICHUPAY_API_KEY;
  if (!key) throw new Error("TICHUPAY_API_KEY não configurado");
  return key;
}

/** A API devolve "data:image/png;base64,..." e o front já prefixa o data URL */
function stripDataUrl(value: unknown) {
  if (typeof value !== "string" || !value) return null;
  const comma = value.indexOf(",");
  return value.startsWith("data:") && comma >= 0 ? value.slice(comma + 1) : value;
}

function normalize(raw: Record<string, unknown>): TichuPix {
  return {
    id: String(raw.id ?? raw.transaction_id ?? ""),
    txid: String(raw.txid ?? ""),
    externalId: (raw.external_id as string | null) ?? null,
    status: (String(raw.status || "pending") as TichuPixStatus),
    amountReais: Number(raw.amount ?? 0),
    pixCopyPaste: (raw.pix_copia_cola as string | null) ?? null,
    qrCodeBase64: stripDataUrl(raw.qr_code_base64),
    expiresAt: (raw.expires_at as string | null) ?? null,
  };
}

async function request(path: string, init?: RequestInit) {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: {
      "x-api-key": apiKey(),
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
    cache: "no-store",
  });
  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    // resposta não-JSON
  }
  if (!res.ok) {
    const message =
      (data.error as string) || (data.message as string) || `TichuPay HTTP ${res.status}`;
    throw new Error(message);
  }
  return data;
}

export async function createTichuPix(params: {
  amountReais: number;
  description: string;
  externalId: string;
  webhookUrl?: string | null;
  customer?: { id: string; name?: string };
}) {
  const data = await request("/api/pix/create", {
    method: "POST",
    body: JSON.stringify({
      amount: Number(params.amountReais.toFixed(2)),
      description: params.description,
      external_id: params.externalId,
      ...(params.webhookUrl ? { webhook_url: params.webhookUrl } : {}),
      expiration: 1800,
      ...(params.customer ? { customer: params.customer } : {}),
      product: { id: "saldo-zayonotp", name: "Saldo ZayonOTP" },
      reuse_pending: false,
    }),
  });
  return normalize((data.transaction as Record<string, unknown>) || data);
}

export async function getTichuPix(id: string) {
  const data = await request(`/api/pix/${encodeURIComponent(id)}`);
  return normalize(data);
}

/** Header X-Webhook-Signature: t=<unix>,v1=<hmac_hex> sobre "<unix>.<body_cru>" */
export function verifyTichuSignature(rawBody: string, header: string | null) {
  const secret = process.env.TICHUPAY_WEBHOOK_SECRET;
  // sem secret só em dev; em produção o webhook exige assinatura
  if (!secret) return process.env.NODE_ENV !== "production" && !process.env.RAILWAY_ENVIRONMENT;
  if (!header) return false;

  const fields = Object.fromEntries(
    header.split(",").map((part) => {
      const [k, ...rest] = part.trim().split("=");
      return [k, rest.join("=")];
    })
  ) as Record<string, string>;

  const t = Number(fields.t);
  if (!fields.v1 || !Number.isFinite(t)) return false;
  if (Math.abs(Date.now() / 1000 - t) > 300) return false;

  const expected = createHmac("sha256", secret).update(`${fields.t}.${rawBody}`).digest("hex");
  const received = Buffer.from(fields.v1, "hex");
  const wanted = Buffer.from(expected, "hex");
  return received.length === wanted.length && timingSafeEqual(received, wanted);
}

/** URL pública do app — webhook só funciona com HTTPS acessível pela internet */
export function publicWebhookUrl() {
  const base =
    process.env.APP_PUBLIC_URL ||
    (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : "") ||
    process.env.NEXTAUTH_URL ||
    "";
  if (!base.startsWith("https://")) return null;
  return `${base.replace(/\/$/, "")}/api/wallet/webhook`;
}

/** PIX de mentira para desenvolvimento sem chave */
export function createMockPix(params: { amountReais: number; externalId: string }) {
  const code = `00020126580014BR.GOV.BCB.PIX0136${params.externalId}520400005303986540${params.amountReais.toFixed(2)}5802BR5919ZAYONOTP PAGAMENTOS6009SAO PAULO62070503***6304ABCD`;
  return {
    id: `mock_${params.externalId}`,
    status: "pending" as TichuPixStatus,
    pixCopyPaste: code,
    qrCodeBase64: null as string | null,
  };
}
