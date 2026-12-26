import {
  cachedProviderRead,
  hasProviderApiKey,
  providerRequest,
  OtpGmailError,
} from "./otpgmail";

export { OtpGmailError, hasProviderApiKey };

/* ───────── Mail shop (Gmail temporário) ───────── */

export type MailShopProduct = {
  warehouse: number;
  code: string;
  name: string;
  description?: string;
  terms?: string;
  delivers: string[];
  priceVnd: number;
  listPriceVnd?: number;
  stock: number;
  available: boolean;
  maxQty: number;
};

export async function getMailShopProducts(): Promise<{
  products: MailShopProduct[];
  auto?: { warehouse: number; priceVnd: number; available: boolean };
}> {
  if (!hasProviderApiKey()) return demoMailShop();
  try {
    const json = await providerRequest<{
      data: {
        products: MailShopProduct[];
        auto?: { warehouse: number; priceVnd: number; available: boolean };
      };
    }>("/v1/mail-shop/products");
    return json.data;
  } catch {
    return demoMailShop();
  }
}

export async function createMailShopOrder(input: {
  warehouse?: number;
  product?: string;
  quantity: number;
  idempotencyKey: string;
}) {
  if (!hasProviderApiKey()) {
    return demoMailShopOrder(input);
  }
  const json = await providerRequest<{ data: Record<string, unknown> }>(
    "/v1/mail-shop/orders",
    {
      method: "POST",
      body: JSON.stringify({
        warehouse: input.warehouse,
        product: input.product,
        quantity: input.quantity,
      }),
      idempotencyKey: input.idempotencyKey,
    }
  );
  return json.data;
}

function demoMailShop() {
  return {
    products: [
      {
        warehouse: 1,
        code: "gm_cookie",
        name: "Gmail com cookies + inbox",
        description: "E-mail · senha · cookies · link da inbox",
        delivers: ["email", "password", "cookies", "inboxUrl", "loginUrl"],
        priceVnd: 3300,
        stock: 1840,
        available: true,
        maxQty: 100,
      },
      {
        warehouse: 2,
        code: "gm_login",
        name: "Gmail com login rápido",
        description: "E-mail · senha · link de login",
        delivers: ["email", "password", "loginUrl"],
        priceVnd: 6000,
        stock: 141,
        available: true,
        maxQty: 50,
      },
      {
        warehouse: 3,
        code: "gm_2fa",
        name: "Gmail com 2FA + cookies",
        description: "E-mail · senha · 2FA · cookies · inbox",
        delivers: ["email", "password", "twofa", "cookies", "inboxUrl"],
        priceVnd: 3300,
        stock: 920,
        available: true,
        maxQty: 100,
      },
    ],
    auto: { warehouse: 99, priceVnd: 3300, available: true },
  };
}

function demoMailShopOrder(input: {
  warehouse?: number;
  product?: string;
  quantity: number;
}) {
  const items = Array.from({ length: input.quantity }, (_, i) => ({
    lineNo: i + 1,
    email: `user${1000 + i}@gmail.com`,
    password: `Pass${i}!demo`,
    loginUrl: "https://accounts.google.com",
    inboxUrl: null,
  }));
  return {
    id: `demo-ms-${Date.now()}`,
    status: "completed",
    warehouse: input.warehouse ?? 99,
    quantity: input.quantity,
    deliveredCount: input.quantity,
    unitPriceVnd: 3300,
    totalVnd: 3300 * input.quantity,
    items,
    demo: true,
  };
}

/* ───────── Proxy ───────── */

export type ProxyProduct = {
  key: string;
  kho: number;
  productId: number;
  type: string;
  grade: string;
  nameKey: string;
  name: string;
  protocol: string;
  stock: number;
  daysMeaning: string;
  plans: Array<{
    id: number;
    days: number;
    priceVnd: number;
    available: boolean;
  }>;
  warranty?: {
    planId: number;
    minDays: number;
    maxDays: number;
    defaultDays: number;
    basePriceVnd: number;
    perDayVnd: number;
    available: boolean;
  } | null;
  autoReplace?: { available: boolean; priceVnd: number } | null;
};

export async function getProxyCatalog(): Promise<{
  enabled: boolean;
  maxQuantity: number;
  products: ProxyProduct[];
}> {
  if (!hasProviderApiKey()) return demoProxyCatalog();
  try {
    const json = await providerRequest<{
      data: { enabled: boolean; maxQuantity: number; products: ProxyProduct[] };
    }>("/v1/proxy/catalog");
    return json.data;
  } catch {
    return demoProxyCatalog();
  }
}

export async function createProxyOrder(input: {
  productId: number;
  days?: number;
  quantity: number;
  autoReplace?: boolean;
  idempotencyKey: string;
}) {
  if (!hasProviderApiKey()) return demoProxyOrder(input);
  const json = await providerRequest<{ data: Record<string, unknown> }>(
    "/v1/proxy/orders",
    {
      method: "POST",
      body: JSON.stringify({
        productId: input.productId,
        days: input.days ?? 30,
        quantity: input.quantity,
        autoReplace: input.autoReplace ?? false,
      }),
      idempotencyKey: input.idempotencyKey,
    }
  );
  return json.data;
}

function demoProxyCatalog() {
  return {
    enabled: true,
    maxQuantity: 100,
    products: [
      {
        key: "k1-5",
        kho: 1,
        productId: 5,
        type: "datacenter_vn",
        grade: "good",
        nameKey: "datacenter_vn.good",
        name: "Datacenter VN · Good",
        protocol: "http",
        stock: 1476,
        daysMeaning: "warranty",
        plans: [{ id: 17, days: 30, priceVnd: 1400, available: true }],
        warranty: {
          planId: 17,
          minDays: 1,
          maxDays: 90,
          defaultDays: 30,
          basePriceVnd: 450,
          perDayVnd: 30,
          available: true,
        },
        autoReplace: { available: true, priceVnd: 50 },
      },
      {
        key: "k1-4",
        kho: 1,
        productId: 4,
        type: "datacenter_us",
        grade: "good",
        nameKey: "datacenter_us.good",
        name: "Datacenter US · Good",
        protocol: "http",
        stock: 810,
        daysMeaning: "warranty",
        plans: [{ id: 13, days: 30, priceVnd: 1200, available: true }],
        warranty: {
          planId: 13,
          minDays: 1,
          maxDays: 90,
          defaultDays: 30,
          basePriceVnd: 400,
          perDayVnd: 28,
          available: true,
        },
        autoReplace: { available: true, priceVnd: 50 },
      },
      {
        key: "k1-6",
        kho: 1,
        productId: 6,
        type: "residential_br",
        grade: "good",
        nameKey: "residential_br.good",
        name: "Residencial BR · Good",
        protocol: "http",
        stock: 320,
        daysMeaning: "warranty",
        plans: [{ id: 21, days: 30, priceVnd: 2800, available: true }],
        warranty: {
          planId: 21,
          minDays: 1,
          maxDays: 60,
          defaultDays: 30,
          basePriceVnd: 900,
          perDayVnd: 60,
          available: true,
        },
        autoReplace: { available: false, priceVnd: 0 },
      },
    ],
  };
}

function demoProxyOrder(input: {
  productId: number;
  days?: number;
  quantity: number;
}) {
  const items = Array.from({ length: input.quantity }, (_, i) => ({
    id: `px-demo-${i}`,
    host: `1.2.3.${10 + i}`,
    port: 8000 + i,
    user: `u${i}`,
    pass: `p${i}`,
    proxy: `http://u${i}:p${i}@1.2.3.${10 + i}:${8000 + i}`,
  }));
  return {
    id: `demo-px-${Date.now()}`,
    status: "completed",
    quantity: input.quantity,
    days: input.days ?? 30,
    unitPriceVnd: 1400,
    totalVnd: 1400 * input.quantity,
    deliveredCount: input.quantity,
    items,
    demo: true,
  };
}

/* ───────── Números já vendidos (a venda foi encerrada; só consulta para reembolso) ───────── */

export type ProviderPhoneOrder = {
  id: string;
  status: string;
  phone: string | null;
  code: string | null;
  codes?: string[];
  canCancel?: boolean;
  priceVnd?: number;
  refundVnd?: number;
  expiresAt?: number | null;
  [key: string]: unknown;
};

export async function getPhoneOrder(id: string): Promise<ProviderPhoneOrder | null> {
  if (!hasProviderApiKey() || id.startsWith("ph-demo-")) return null;
  return cachedProviderRead(`phone:${id}`, async () => {
    const json = await providerRequest<{ data: ProviderPhoneOrder }>(
      `/v1/phone/orders/${encodeURIComponent(id)}`
    );
    return json.data;
  });
}
