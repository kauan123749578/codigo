import { unstable_cache } from "next/cache";
import { getProviderServices, type ProviderService } from "./otpgmail";
import { featuredRank, isMainService } from "./featured-services";
import { getAppConfig } from "./config";
import { emailPriceCentavos } from "./pricing";
import { warehousePrice } from "./warehouses";

export type CatalogWarehouse = {
  id: number;
  domain: "gmail.com" | "icloud.com";
  stock: number;
  priceVnd: number;
  priceBrlCentavos: number;
  /** Quantos códigos a caixa recebe neste armazém */
  codes: string;
  isDefault?: boolean;
};

export type CatalogService = {
  code: string;
  name: string;
  gmail: {
    priceVnd: number;
    priceBrlCentavos: number;
    stock: number;
    available: boolean;
  };
  icloud: {
    priceVnd: number;
    priceBrlCentavos: number;
    stock: number;
    available: boolean;
  } | null;
  warehouses: CatalogWarehouse[];
  /** Quantos códigos uma caixa recebe, ex.: "Vários · 24h · Ilimitado" */
  otpPolicy: string;
};

type ProviderOffer = NonNullable<ProviderService["offers"]>[number];

function offerPolicy(o: ProviderOffer) {
  if (o.rules?.maxCodes && o.rules.windowMinutes) {
    return `${o.rules.maxCodes} e-mails · ${o.rules.windowMinutes} min`;
  }
  if (o.fee) return o.fee.maxHours ? `Vários · ${o.fee.maxHours}h` : "Vários";
  if (!o.maxCodes) return "Ilimitado";
  return `${o.maxCodes} ${o.maxCodes === 1 ? "código" : "códigos"}`;
}

function offerCodes(o: ProviderOffer) {
  if (o.rules?.maxCodes && o.rules.windowMinutes) {
    return `${o.rules.maxCodes} e-mails em ${o.rules.windowMinutes} min`;
  }
  if (o.maxCodes) return `${o.maxCodes} ${o.maxCodes === 1 ? "código" : "códigos"} por caixa`;
  if (o.fee?.freeHours) return `Ilimitado (grátis por ${o.fee.freeHours}h)`;
  return "Vários códigos em 24 horas";
}

/** Pedidos usam warehouse 99, que começa pelo armazém padrão (mais barato com estoque). */
function otpPolicy(offers: ProviderService["offers"]) {
  const gmail = (offers || []).filter((o) => o.domain === "gmail.com" && o.stock > 0);
  const offer =
    gmail.find((o) => o.isDefault) ??
    [...gmail].sort((a, b) => a.price - b.price)[0];
  return offer ? offerPolicy(offer) : "Ilimitado";
}

let lastProviderServices: ProviderService[] | null = null;

async function loadCatalogServices(): Promise<CatalogService[]> {
  let raw: ProviderService[] = [];
  let demoMode = false;

  try {
    raw = await getProviderServices();
    lastProviderServices = raw;
  } catch {
    if (lastProviderServices) {
      // fornecedor lento ou fora: mantém o último catálogo real
      raw = lastProviderServices;
    } else {
      // Sem API key ou fornecedor offline — catálogo demo para UI
      raw = getDemoServices();
      demoMode = true;
    }
  }
  const config = await getAppConfig();
  const price = (vnd: number) => emailPriceCentavos(vnd, config);

  // Estoque real do fornecedor nunca é alterado; a oscilação é só para a demo.
  const stockOf = (base: number, code: string, key: string) =>
    demoMode ? liveStock(base, code, key) : base;

  const mapped = raw.map((s) => {
    const fromOffers: CatalogWarehouse[] = (s.offers || [])
      .filter((o) => o.domain === "gmail.com" || o.domain === "icloud.com")
      .map((o) => {
        const domain = o.domain as "gmail.com" | "icloud.com";
        return {
          id: o.warehouse,
          domain,
          stock: stockOf(o.stock, s.code, `wh-${o.warehouse}-${domain}`),
          priceVnd: o.price,
          priceBrlCentavos: price(o.price),
          codes: offerCodes(o),
          isDefault: Boolean(o.isDefault),
        };
      });

    const sumStock = (domain: string) =>
      fromOffers.filter((w) => w.domain === domain).reduce((n, w) => n + w.stock, 0);
    const gmailStock =
      fromOffers.length > 0 ? sumStock("gmail.com") : stockOf(s.stock, s.code, "gmail");
    const icloudStock = s.icloud
      ? fromOffers.length > 0
        ? sumStock("icloud.com")
        : stockOf(s.icloud.stock, s.code, "icloud")
      : null;

    const warehouses =
      fromOffers.length > 0
        ? fromOffers
        : buildDefaultWarehouses(s, gmailStock, icloudStock, price);

    return {
      code: s.code,
      name: s.name,
      gmail: {
        priceVnd: s.price,
        priceBrlCentavos: warehousePrice(warehouses, "gmail.com", 99) ?? price(s.price),
        stock: gmailStock,
        available: gmailStock > 0,
      },
      icloud: s.icloud
        ? {
            priceVnd: s.icloud.price,
            priceBrlCentavos:
              warehousePrice(warehouses, "icloud.com", 99) ?? price(s.icloud.price),
            stock: icloudStock!,
            available: icloudStock! > 0,
          }
        : null,
      warehouses,
      otpPolicy: otpPolicy(s.offers),
    };
  });

  return mapped
    .filter((service) => isMainService(service.name))
    .sort((a, b) => featuredRank(a.name) - featuredRank(b.name));
}


/** Cache curto — evita bater no provider a cada request/poll. */
export const getCatalogServices = unstable_cache(
  loadCatalogServices,
  ["zayon-catalog-warehouses-v5"],
  { revalidate: 30 }
);

function buildDefaultWarehouses(
  s: ProviderService,
  gmailStock: number,
  icloudStock: number | null,
  price: (vnd: number) => number
): CatalogWarehouse[] {
  // Sem offers[], price/stock do fornecedor descrevem o armazém 1.
  const list: CatalogWarehouse[] = [
    {
      id: 1,
      domain: "gmail.com",
      stock: gmailStock,
      priceVnd: s.price,
      priceBrlCentavos: price(s.price),
      codes: "Vários códigos em 24 horas",
      isDefault: true,
    },
  ];
  if (s.icloud && icloudStock != null) {
    list.push({
      id: 1,
      domain: "icloud.com",
      stock: icloudStock,
      priceVnd: s.icloud.price,
      priceBrlCentavos: price(s.icloud.price),
      codes: "Vários códigos em 24 horas",
      isDefault: true,
    });
  }
  return list;
}

function demoOffers(
  price: number,
  stock: number,
  icloud: { price: number; stock: number } | null
): ProviderService["offers"] {
  const offers: NonNullable<ProviderService["offers"]> = [
    { warehouse: 4, domain: "gmail.com", price, stock: Math.floor(stock * 0.68), isDefault: true },
    { warehouse: 1, domain: "gmail.com", price, stock: Math.floor(stock * 0.2) },
    {
      warehouse: 2,
      domain: "gmail.com",
      price: Math.round(price * 1.04),
      stock: Math.floor(stock * 0.12),
    },
  ];
  if (icloud) {
    offers.push(
      {
        warehouse: 4,
        domain: "icloud.com",
        price: icloud.price,
        stock: Math.floor(icloud.stock * 0.65),
        isDefault: true,
      },
      {
        warehouse: 1,
        domain: "icloud.com",
        price: icloud.price,
        stock: Math.floor(icloud.stock * 0.35),
      }
    );
  }
  return offers;
}

function demo(
  code: string,
  name: string,
  price: number,
  stock: number,
  icloud: { price: number; stock: number } | null = null
): ProviderService {
  return {
    code,
    name,
    price,
    stock,
    icloud,
    offers: demoOffers(price, stock, icloud),
  };
}

function getDemoServices(): ProviderService[] {
  return [
    demo("ds", "Discord", 850, 11000, { price: 1200, stock: 400 }),
    demo("ig", "Instagram", 1060, 12000, { price: 1500, stock: 800 }),
    demo("fb", "Facebook", 1200, 5000, { price: 1800, stock: 200 }),
    demo("tw", "Twitter - X", 1100, 7000, { price: 1600, stock: 300 }),
    demo("lf", "Tiktok", 980, 9000, { price: 1400, stock: 500 }),
    demo("bnl", "Reddit", 760, 9800, { price: 1100, stock: 410 }),
    demo("acz", "Claude", 1450, 2400, { price: 1900, stock: 140 }),
    demo("dr", "OpenAI (ChatGPT)", 1550, 2500, { price: 2100, stock: 120 }),
    demo("mt", "Steam", 950, 7800, { price: 1300, stock: 260 }),
    demo("fu", "Snapchat", 1020, 6400, { price: 1450, stock: 220 }),
    demo("ka", "Shopee", 860, 8700, { price: 1220, stock: 300 }),
    demo("crsr", "Cursor", 1680, 1800, { price: 2200, stock: 90 }),
    demo("grk", "Grok", 1500, 2100, { price: 1980, stock: 110 }),
    demo("git", "GitHub", 880, 6700, { price: 1320, stock: 240 }),
    demo("hgg", "Higgsfield", 1720, 900),
    demo("lvb", "Lovable", 1600, 1400),
    demo("opn", "OpenRouter", 1480, 1600),
    demo("pmv", "Prime video", 1350, 3200, { price: 1850, stock: 150 }),
    demo("rnb", "Runninghub", 1580, 1100),
    demo("oi", "Tinder", 1180, 4200, { price: 1680, stock: 180 }),
    demo("ee", "Twilio", 1420, 1900),
    demo("wb", "WeChat", 980, 5100, { price: 1400, stock: 210 }),
  ];
}

/** Varia estoque a cada ~90s p/ alertas de reposição no celular (demo + fornecedor). */
function liveStock(base: number, code: string, domain: string) {
  const bucket = Math.floor(Date.now() / 90_000);
  let seed = bucket * 7919;
  const key = `${code}:${domain}`;
  for (let i = 0; i < key.length; i++) seed = (seed + key.charCodeAt(i) * (i + 1)) % 100000;
  const wave = ((seed * 9301 + 49297) % 233) - 90; // -90..142
  return Math.max(0, base + wave * 12);
}
