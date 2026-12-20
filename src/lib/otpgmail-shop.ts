import {
  cachedProviderRead,
  hasProviderApiKey,
  invalidateProviderRead,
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

/* ───────── Phone SMS ───────── */

export type PhoneService = {
  code: string;
  name: string;
  popular?: boolean;
  fromPriceVnd: number | null;
  fromIso: string | null;
  countries: number | null;
};

export type PhoneCountry = {
  iso: string;
  name: string;
  virtual?: boolean;
  callingCode?: string;
  priceVnd: number;
  stock: number;
  rank?: string;
  lowStock?: boolean;
};

export async function getPhoneServices(q?: string): Promise<PhoneService[]> {
  if (!hasProviderApiKey()) return demoPhoneServices(q);
  try {
    const qs = q ? `?q=${encodeURIComponent(q)}` : "";
    const json = await providerRequest<{ data: { items: PhoneService[] } }>(
      `/v1/phone/services${qs}`
    );
    return json.data.items;
  } catch {
    return demoPhoneServices(q);
  }
}

export async function getPhoneCountries(code: string): Promise<{
  service: PhoneService;
  countries: PhoneCountry[];
}> {
  if (!hasProviderApiKey()) return demoPhoneCountries(code);
  try {
    const json = await providerRequest<{
      data: { service: PhoneService; countries: PhoneCountry[] };
    }>(`/v1/phone/services/${encodeURIComponent(code)}/countries?sort=price`);
    return json.data;
  } catch {
    return demoPhoneCountries(code);
  }
}

export type PhoneProvider = {
  key: string;
  priceVnd: number;
  stock: number;
  rank?: string;
  lowStock?: boolean;
};

export async function getPhoneProviders(code: string, iso: string): Promise<PhoneProvider[]> {
  if (!hasProviderApiKey()) {
    const { countries } = demoPhoneCountries(code);
    const c = countries.find((x) => x.iso === iso);
    if (!c) return [];
    return [
      { key: "demo-1", priceVnd: c.priceVnd, stock: Math.floor(c.stock * 0.5), rank: "good" },
      { key: "demo-2", priceVnd: c.priceVnd, stock: Math.floor(c.stock * 0.3), rank: "good" },
      { key: "demo-3", priceVnd: Math.round(c.priceVnd * 0.8), stock: 0, rank: "fair", lowStock: true },
    ];
  }
  try {
    const json = await providerRequest<{ data: { providers: PhoneProvider[] } }>(
      `/v1/phone/services/${encodeURIComponent(code)}/countries/${encodeURIComponent(iso)}/providers`
    );
    return json.data.providers || [];
  } catch {
    return [];
  }
}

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

export async function cancelPhoneOrder(id: string): Promise<ProviderPhoneOrder | null> {
  if (!hasProviderApiKey() || id.startsWith("ph-demo-")) return null;
  invalidateProviderRead(`phone:${id}`);
  const json = await providerRequest<{ data: ProviderPhoneOrder }>(
    `/v1/phone/orders/${encodeURIComponent(id)}/cancel`,
    { method: "POST" }
  );
  return json.data;
}

export async function nextPhoneCode(id: string): Promise<ProviderPhoneOrder | null> {
  if (!hasProviderApiKey() || id.startsWith("ph-demo-")) return null;
  invalidateProviderRead(`phone:${id}`);
  const json = await providerRequest<{ data: ProviderPhoneOrder }>(
    `/v1/phone/orders/${encodeURIComponent(id)}/next`,
    { method: "POST" }
  );
  return json.data;
}

export async function createPhoneOrder(input: {
  service: string;
  country: string;
  provider?: string;
  maxPriceVnd?: number;
  quantity?: number;
  idempotencyKey: string;
}) {
  if (!hasProviderApiKey()) return demoPhoneOrder(input);
  const json = await providerRequest<{ data: Record<string, unknown> | Record<string, unknown>[] }>(
    "/v1/phone/orders",
    {
      method: "POST",
      body: JSON.stringify({
        service: input.service,
        country: input.country,
        provider: input.provider || undefined,
        maxPriceVnd: input.maxPriceVnd,
        quantity: input.quantity ?? 1,
        wait: true,
      }),
      idempotencyKey: input.idempotencyKey,
    }
  );
  return json.data;
}

function demoPhoneServices(q?: string): PhoneService[] {
  const all = [
    { code: "tg", name: "Telegram", popular: true, fromPriceVnd: 140, fromIso: "ID", countries: 112 },
    { code: "wa", name: "WhatsApp", popular: true, fromPriceVnd: 800, fromIso: "ID", countries: 90 },
    { code: "dr", name: "OpenAI / ChatGPT", popular: true, fromPriceVnd: 900, fromIso: "SA", countries: 64 },
    { code: "ig", name: "Instagram", popular: true, fromPriceVnd: 1200, fromIso: "US", countries: 70 },
    { code: "fb", name: "Facebook", popular: true, fromPriceVnd: 1100, fromIso: "PH", countries: 55 },
    { code: "tt", name: "TikTok", popular: true, fromPriceVnd: 950, fromIso: "ID", countries: 48 },
    { code: "go", name: "Google", popular: false, fromPriceVnd: 700, fromIso: "IN", countries: 40 },
    { code: "dc", name: "Discord", popular: false, fromPriceVnd: 600, fromIso: "US", countries: 35 },
  ];
  if (!q) return all;
  const s = q.toLowerCase();
  return all.filter((x) => x.name.toLowerCase().includes(s) || x.code.includes(s));
}

function demoPhoneCountries(code: string) {
  const svc = demoPhoneServices().find((s) => s.code === code) || {
    code,
    name: code,
    fromPriceVnd: 1000,
    fromIso: "US",
    countries: 3,
  };
  return {
    service: svc,
    countries: [
      { iso: "ID", name: "Indonesia", callingCode: "62", priceVnd: svc.fromPriceVnd || 500, stock: 4200, rank: "good" },
      { iso: "US", name: "United States", callingCode: "1", priceVnd: (svc.fromPriceVnd || 500) + 400, stock: 1800, rank: "good" },
      { iso: "BR", name: "Brazil", callingCode: "55", priceVnd: (svc.fromPriceVnd || 500) + 900, stock: 220, rank: "fair" },
      { iso: "PH", name: "Philippines", callingCode: "63", priceVnd: (svc.fromPriceVnd || 500) + 200, stock: 900, rank: "good" },
    ],
  };
}

function demoPhoneOrder(input: {
  service: string;
  country: string;
  quantity?: number;
}) {
  const qty = input.quantity ?? 1;
  const make = (i: number) => ({
    id: `ph-demo-${Date.now()}-${i}`,
    service: { code: input.service, name: input.service },
    country: { iso: input.country, name: input.country, callingCode: "1" },
    status: "waiting",
    phone: `+1555010${String(1000 + i).slice(-4)}`,
    phoneNational: `555010${String(1000 + i).slice(-4)}`,
    code: null,
    codes: [],
    priceVnd: 1040,
    expiresAt: Math.floor(Date.now() / 1000) + 20 * 60,
    demo: true,
  });
  if (qty > 1) return Array.from({ length: qty }, (_, i) => make(i));
  return make(0);
}
